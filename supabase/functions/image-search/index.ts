const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Simple in-memory rate limiter: 10 requests / 60s per IP
const buckets = new Map<string, { count: number; reset: number }>();
const LIMIT = 10;
const WINDOW_MS = 60_000;

function rateLimit(ip: string) {
  const now = Date.now();
  const b = buckets.get(ip);
  if (!b || now > b.reset) {
    buckets.set(ip, { count: 1, reset: now + WINDOW_MS });
    return { ok: true, retryAfter: 0 };
  }
  if (b.count >= LIMIT) return { ok: false, retryAfter: Math.ceil((b.reset - now) / 1000) };
  b.count++;
  return { ok: true, retryAfter: 0 };
}

const SYSTEM =
  "You identify the main product in an image for a Bangladeshi online shop catalogue. " +
  "First decide WHAT the product is (its type and who it is for), then its main colour. " +
  "Respond with ONLY 2-5 short search keywords (in English): audience (ladies/mens/kids) + " +
  "colour + product type. The product type MUST be one of these catalogue words: saree, " +
  "three piece, borka, hijab, hoodie, polo, t-shirt, panjabi, lehenga, gown, kurti, dress, " +
  "jacket, sweater, sweatshirt, shirt, pant, trouser, watch, smart watch, bag, purse, " +
  "bedsheet, comforter, headphone, speaker, trimmer, fan, power bank. " +
  "No punctuation, no explanation. Examples: 'ladies pink saree', 'mens black hoodie', " +
  "'floral bedsheet'.";

// A keyword answer is only useful if it names a product type; fragments like
// "men" (truncated thinking-model output) must fall through to the next model.
const TYPE_WORDS = [
  "saree", "sharee", "sari", "three piece", "borka", "burqa", "abaya", "hijab",
  "hoodie", "polo", "t-shirt", "tshirt", "panjabi", "lehenga", "gown", "kurti",
  "dress", "jacket", "sweater", "sweatshirt", "shirt", "pant", "trouser",
  "watch", "bag", "purse", "wallet", "bedsheet", "comforter", "katha",
  "blanket", "headphone", "speaker", "trimmer", "fan", "power bank", "camera",
];
function hasTypeWord(kw: string): boolean {
  return TYPE_WORDS.some((w) => kw.includes(w));
}

async function callProvider(
  url: string,
  key: string,
  model: string,
  images: string[],
  mode: "single" | "combined",
): Promise<string | null> {
  const text =
    mode === "combined"
      ? `Analyze these ${images.length} images together. Identify the common product type or what they jointly suggest. Return short search keywords only.`
      : "What product is in this image? Give short search keywords.";
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: SYSTEM },
          {
            role: "user",
            content: [
              { type: "text", text },
              ...images.map((u) => ({ type: "image_url", image_url: { url: u } })),
            ],
          },
        ],
        // Thinking models spend output tokens on reasoning first; 40 truncated
        // answers to fragments like "men". Give room, ask for no reasoning.
        max_tokens: 512,
        reasoning_effort: "none",
        temperature: 0.2,
      }),
    });
    if (!resp.ok) {
      console.error("image-search provider error", model, resp.status, (await resp.text()).slice(0, 300));
      return null;
    }
    const data = await resp.json();
    const kw = String(data.choices?.[0]?.message?.content || "")
      .replace(/[^a-zA-Z0-9 -]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    const mapped = kw
      .replace(/\bbed\b/g, "bedsheet")
      .replace(/\bsari\b/g, "saree")
      .replace(/\bsneakers?\b/g, "shoes");
    return mapped || null;
  } catch (e) {
    console.error("image-search provider failed", model, e);
    return null;
  }
}

/** Owner's Gemini key first, legacy Lovable gateway second. Null = both down. */
async function extractKeywords(
  images: string[],
  mode: "single" | "combined",
): Promise<string | null> {
  const gemini = Deno.env.get("GEMINI_API_KEY");
  if (gemini) {
    for (const model of ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-3-flash-preview"]) {
      const kw = await callProvider(
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        gemini,
        model,
        images,
        mode,
      );
      if (kw && hasTypeWord(kw)) return kw;
    }
  }
  const lovable = Deno.env.get("LOVABLE_API_KEY");
  if (lovable) {
    const kw = await callProvider(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      lovable,
      "google/gemini-2.5-flash",
      images,
      mode,
    );
    if (kw && hasTypeWord(kw)) return kw;
  }
  return null;
}

const FAIL_BN =
  "দুঃখিত, ছবিটা এখন চিনতে পারলাম না। একটু পরে আবার চেষ্টা করুন, অথবা প্রোডাক্টের নাম লিখে সার্চ করুন।";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    const rl = rateLimit(ip);
    if (!rl.ok) {
      return json({
        keywords: "",
        combined: "",
        perImage: [],
        message: `একটু ধীরে! ${rl.retryAfter} সেকেন্ড পরে আবার চেষ্টা করুন।`,
      });
    }
    const body = await req.json();
    const images: string[] = Array.isArray(body.images)
      ? body.images.filter((x: unknown) => typeof x === "string")
      : body.imageBase64
      ? [body.imageBase64]
      : [];
    if (images.length === 0) return json({ keywords: "", message: "আগে একটা ছবি দিন।" });
    if (images.length > 4) return json({ keywords: "", message: "সর্বোচ্চ ৪টা ছবি দেওয়া যাবে।" });

    if (images.length === 1) {
      const kw = await extractKeywords(images, "single");
      if (!kw) return json({ keywords: "", combined: "", perImage: [], message: FAIL_BN });
      return json({ keywords: kw, perImage: [kw], combined: kw });
    }
    const [perImageRaw, combinedRaw] = await Promise.all([
      Promise.all(images.map((img) => extractKeywords([img], "single"))),
      extractKeywords(images, "combined"),
    ]);
    const perImage = perImageRaw.filter((x): x is string => !!x);
    const combined = combinedRaw || perImage[0] || "";
    if (!combined) return json({ keywords: "", combined: "", perImage: [], message: FAIL_BN });
    return json({
      keywords: combined,
      combined,
      perImage: perImage.length ? perImage : [combined],
    });
  } catch (e) {
    console.error("image-search error", e);
    return json({ keywords: "", combined: "", perImage: [], message: FAIL_BN });
  }
});
