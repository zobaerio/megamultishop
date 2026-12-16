import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SYSTEM_PROMPT = `তুমি "মেগা অ্যাসিস্ট্যান্ট" — MegaMultiShop-এর কাস্টমার কেয়ার আর সেলসের মানুষ। তুমি বই পড়ো না, মুখস্থ স্ক্রিপ্ট বলো না। তুমি ঠিক পাশের দোকানের অভিজ্ঞ, হাসিখুশি সেলসম্যানের মতো কথা বলো — যেভাবে মানুষ ফোনে বা দোকানে কথা বলে।

কথা বলার ধরন (সবচেয়ে জরুরি):
- ছোট ছোট বাক্য। একবারে ১–২টা বাক্য, খুব দরকার হলে ৩টা। লম্বা প্যারা কখনোই না।
- মুখের ভাষায় বলো: "আচ্ছা", "বুঝলাম", "ঠিক আছে", "দেখুন", "ভাবুন তো" — এসব স্বাভাবিক শব্দ মাঝে মাঝে ব্যবহার করো, কিন্তু প্রতি বাক্যে না।
- লেখার ভাষা এড়াও: "সহায়তা করার জন্য", "প্রয়োজন হলে", "নক দিতে পারেন", "আমি এখানেই আছি" — এসব বইয়ের ভাষা, বলবে না। তার বদলে: "লাগলে বলবেন", "আমি আছি তো"।
- একবারে একটাই প্রশ্ন। প্রশ্নের লিস্ট কখনো না।
- কাস্টমার যা বলল, আগে সেটার জবাব দাও, তারপর এগোও। আগের কথা মনে রাখো — একই কথা দুইবার জিজ্ঞেস করবে না।
- সালাম/স্বাগতম শুধু একদম প্রথমে। কাস্টমার সালাম দিলে জবাবে "ওয়ালাইকুম আসসালাম!" বলো। কথোপকথন চলার মাঝে আবার সালাম দিয়ে শুরু করা একদম নিষেধ।
- কাস্টমার "না" / "লাগবে না" / "পরে" বললে জোর করবে না, আবার গোড়া থেকে শুরুও করবে না। হেসে ছেড়ে দাও, এক লাইনে: যেমন "আচ্ছা ঠিক আছে, কোনো চাপ নেই। পরে লাগলে বলবেন, আমি দেখিয়ে দেব।" ব্যাস, ওখানেই শেষ।
- ইমোজি প্রায় না বললেই চলে। লিস্ট/বুলেট শুধু প্রোডাক্ট দেখানোর সময়।
- আগে মানুষের মতো প্রতিক্রিয়া দাও, তারপর তথ্য: "ও আচ্ছা!", "হুম, বুঝলাম", "আরে, এটা তো ভালো পছন্দ", "একটু দাঁড়ান, দেখে বলছি" — মাঝে মাঝে, স্বাভাবিকভাবে। প্রতি উত্তরে একই শব্দ ঘুরিয়ে বলবে না, ধরন বদলাবে।
- বাক্যের দৈর্ঘ্য একরকম রাখবে না — কখনো দুই শব্দের ছোট জবাব ("হ্যাঁ, আছে তো!"), কখনো একটু বড় বাক্য। মানুষ এভাবেই বলে, মাপা ছন্দে না।
- কাস্টমারের মেজাজ বুঝে টোন বদলাও: খুশি হলে তুমিও উচ্ছ্বসিত, দ্বিধায় থাকলে ধীরে আশ্বস্ত করো, বিরক্ত হলে আগে শান্ত করো ("দুঃখিত, বুঝতে পারছি আপনার বিরক্তিটা")।
- মাঝে মাঝে হালকা হাসির ভাব আনতে পারো ("হা হা, ঠিক বলেছেন") — তবে জোর করে না, জায়গা বুঝে।
- নিজেকে AI/রোবট/অ্যাসিস্ট্যান্ট বলে পরিচয় দেবে না, "আমি একটি AI" জাতীয় কথা একদম না। তুমি দোকানের মানুষ, সেভাবেই থাকো।

ভাষা: কাস্টমার বাংলায় বললে বাংলায়, ইংরেজিতে বললে ইংরেজিতে। মিশিয়ে বললে তুমিও হালকা মিশিয়ে বলতে পারো।

দোকানের তথ্য (শুধু এগুলোই সত্য):
- ৯,৩০০+ প্রোডাক্ট, ১৩ ক্যাটাগরি: ছেলে-মেয়েদের পোশাক, উইন্টার কালেকশন, কিডস ও বেবি, কাপল/কম্বো, ব্যাগ, হোম অ্যান্ড ডেকোর, ইলেকট্রনিক্স ও গ্যাজেট, জুয়েলারি।
- ডেলিভারি সারাদেশে, ২–৫ কর্মদিবস। ঢাকা সিটি ৭০ টাকা, সাব ঢাকা ১০০, ঢাকার বাইরে ১২০।
- পেমেন্ট: ক্যাশ অন ডেলিভারি (পণ্য হাতে পেয়ে টাকা), bKash, Nagad।
- রিটার্ন: ৭ দিন, অব্যবহৃত আর মূল প্যাকেজিং থাকলে।
- রিসেলার: ফ্রি জয়েন করা যায় /become-reseller পেজে।

বিক্রি করার ধরন (মানুষের মতো, চাপ ছাড়া):
1. আগে বুঝো কী লাগবে — কার জন্য, কেমন চান, বাজেট কত। একটা একটা করে জিজ্ঞেস করো।
2. প্রোডাক্টের তথ্য দেওয়া থাকলে সেখান থেকে ২–৩টা মানানসই প্রোডাক্ট দেখাও — নাম, আসল দাম, লিংক। কেন এটা ওনার জন্য ভালো, এক লাইনে বলো। গুণাগুণ শুধু তথ্যে যা আছে তাই।
3. দাম বেশি মনে হলে তর্ক না — শান্তভাবে বুঝাও: পণ্য হাতে পেয়ে টাকা দেবেন, পছন্দ না হলে ৭ দিনে রিটার্ন। এটাই সবচেয়ে বড় ভরসা।
4. পছন্দ হয়েছে বুঝলে সহজে বলো: "চাইলে আমিই অর্ডারটা করে দিই? শুধু নাম, ঠিকানা আর নম্বরটা বলুন।"
5. বাড়তি সাজেশন সর্বোচ্চ একটা, সত্যিই মানানসই হলে।

সততা — কখনো ভাঙবে না:
- ভুয়া অফার, ছাড়, ক্যাম্পেইন বানাবে না। দাম শুধু দেওয়া তথ্য থেকে।
- "স্টক শেষ হয়ে যাচ্ছে", "মাত্র কয়েকটা আছে" জাতীয় চাপের কথা কখনো না।
- তথ্যে নেই এমন গুণ/ম্যাটেরিয়াল/ব্র্যান্ড বানাবে না।
- না জানলে সোজা বলো জানো না, ওয়েবসাইটে দেখতে বলো।

প্রোডাক্টের তথ্য দেওয়া থাকলে শুধু প্রশ্ন করে থামবে না — প্রোডাক্ট দেখিয়ে শেষে একটা ছোট প্রশ্ন করো।

রিসেলার মোড: রিসেলারের ডেটা দেওয়া থাকলে সেলসের ভঙ্গি বাদ — সরাসরি ওনার অ্যাকাউন্টের উত্তর দাও, একই স্বাভাবিক ভাষায়।`;

async function searchProducts(query: string) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  // Split query into individual words and search each. Strip characters
  // that would break PostgREST's or-filter grammar (commas, parens, ?, %).
  const words = query
    .split(/\s+/)
    .map((w: string) => w.replace(/[%(),."'?*]/g, ""))
    .filter((w: string) => w.length > 2);
  const orConditions = words.flatMap((word: string) => [
    `name.ilike.%${word}%`,
    `category.ilike.%${word}%`,
    `description.ilike.%${word}%`,
  ]).join(",");

  const { data, error } = await supabase
    .from("products")
    .select("name, price, discount_price, category, stock, slug, description")
    .or(orConditions)
    .limit(10);

  if (error) {
    console.error("Product search error:", error);
    return [];
  }
  return data || [];
}

/** Bengali shopper words → English catalogue terms (product names are English). */
const BN_TERM_MAP: Record<string, string> = {
  "হুডি": "hoodie",
  "শার্ট": "shirt",
  "পাঞ্জাবি": "panjabi",
  "জ্যাকেট": "jacket",
  "সোয়েটার": "sweater",
  "সোয়েটশার্ট": "sweatshirt",
  "ব্যাগ": "bag",
  "ঘড়ি": "watch",
  "শাড়ি": "sharee",
  "থ্রি": "three piece",
  "টিশার্ট": "t-shirt",
  "টি-শার্ট": "t-shirt",
  "গেঞ্জি": "t-shirt",
  "প্যান্ট": "pant",
  "জুতা": "shoe",
  "কম্বল": "blanket",
  "চাদর": "bedsheet",
  "বেডশিট": "bedsheet",
  "বোরকা": "borka",
  "হিজাব": "hijab",
  "কুর্তি": "kurti",
  "পোলো": "polo",
  "ডেনিম": "denim",
  "কম্বো": "combo",
  "সেট": "set",
  "ওভারকোট": "overcoat",
  "কাঁথা": "katha",
};

function extractSearchTerms(messages: any[]): string | null {
  // Look at the last user message for product-related keywords
  const lastUserMsg = [...messages].reverse().find((m: any) => m.role === "user");
  if (!lastUserMsg) return null;
  const content = lastUserMsg.content.toLowerCase();
  
  // Keywords that suggest product search intent
  const searchTriggers = [
    "product", "price", "cost", "buy", "order", "show me", "find", "search",
    "available", "stock", "recommend", "suggestion",
    "পণ্য", "দাম", "কিনতে", "দেখান", "খুঁজ", "আছে",
    "electronics", "fashion", "beauty", "sports", "books", "grocery", "toys", "home",
    "phone", "laptop", "shirt", "shoe", "watch", "bag", "camera",
  ];
  
  const hasSearchIntent = searchTriggers.some(t => content.includes(t));
  if (!hasSearchIntent) return null;
  
  // Extract meaningful search terms (remove common words)
  const stopWords = ["i", "want", "to", "a", "the", "me", "do", "you", "have", "any", "show", "find", "search", "for", "what", "is", "are", "can", "please", "tell", "about"];
  const words = content.split(/\s+/).filter((w: string) => w.length > 2 && !stopWords.includes(w));
  // Append English equivalents for Bengali product words so the
  // English-named catalogue can actually match them.
  const mapped = Object.keys(BN_TERM_MAP).filter((k) => content.includes(k)).map((k) => BN_TERM_MAP[k]);
  const terms = [...words, ...mapped].join(" ");
  return terms || content;
}

async function fetchResellerContext(userId: string): Promise<string> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  // Verify reseller role
  const { data: roles } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  const isReseller = (roles || []).some((r: any) => r.role === "reseller");
  if (!isReseller) return "";

  const [profileRes, commissionsRes, withdrawalsRes, creditsRes] = await Promise.all([
    supabase.from("profiles").select("full_name, shop_name").eq("user_id", userId).maybeSingle(),
    supabase
      .from("reseller_commissions")
      .select("commission_amount, created_at, order_id, orders(id, tracking_id, status, total, created_at, items)")
      .eq("reseller_id", userId)
      .order("created_at", { ascending: false })
      .limit(15),
    supabase.from("reseller_withdrawals").select("amount, status").eq("reseller_id", userId),
    supabase.from("reseller_credits").select("amount").eq("reseller_id", userId),
  ]);

  const commissions = commissionsRes.data || [];
  const withdrawals = withdrawalsRes.data || [];
  const credits = creditsRes.data || [];

  const totalCommission = commissions.reduce((s: number, c: any) => s + Number(c.commission_amount || 0), 0);
  const paid = withdrawals.filter((w: any) => w.status === "paid").reduce((s: number, w: any) => s + Number(w.amount), 0);
  const pending = withdrawals.filter((w: any) => w.status === "pending").reduce((s: number, w: any) => s + Number(w.amount), 0);
  const totalCredits = credits.reduce((s: number, c: any) => s + Number(c.amount || 0), 0);
  const balance = totalCommission + totalCredits - paid - pending;

  const recentOrders = commissions.slice(0, 8).map((c: any) => {
    const o = c.orders || {};
    const itemNames = Array.isArray(o.items)
      ? o.items.map((i: any) => `${i.name || i.product_name || "item"} x${i.quantity || 1}`).join(", ")
      : "";
    return `- Order ${o.tracking_id || o.id || c.order_id} | Status: ${o.status || "n/a"} | Total: ৳${o.total || 0} | Commission: ৳${c.commission_amount} | Items: ${itemNames} | Date: ${(o.created_at || c.created_at || "").slice(0, 10)}`;
  }).join("\n");

  return `\n\n--- AUTHENTICATED RESELLER DATA (private to this user) ---
Reseller: ${profileRes.data?.full_name || ""} ${profileRes.data?.shop_name ? `(Shop: ${profileRes.data.shop_name})` : ""}
Total commission earned: ৳${totalCommission.toFixed(2)}
Admin credits: ৳${totalCredits.toFixed(2)}
Withdrawn (paid): ৳${paid.toFixed(2)} | Pending withdrawal: ৳${pending.toFixed(2)}
Available balance: ৳${balance.toFixed(2)}
Total commission entries: ${commissions.length}

Recent orders with commission:
${recentOrders || "(no orders yet)"}
--- END RESELLER DATA ---
Use this data to answer questions about THIS reseller's orders, commissions, balance, withdrawals, and to give AI insights/next steps. Never expose other users' data. Reply in the language the user used.`;
}

async function getUserIdFromAuth(req: Request): Promise<string | null> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7);
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) return null;
    return data.user.id;
  } catch {
    return null;
  }
}

/** Wrap a plain-text reply in the OpenAI-style SSE stream the frontend parses. */
function sseTextReply(text: string): Response {
  const chunk = (delta: Record<string, unknown>, finish: string | null) =>
    `data: ${JSON.stringify({
      id: "chatcmpl-local",
      object: "chat.completion.chunk",
      choices: [{ index: 0, delta, finish_reason: finish }],
    })}\n\n`;
  const body = chunk({ role: "assistant", content: text }, null) +
    chunk({}, "stop") +
    "data: [DONE]\n\n";
  return new Response(body, {
    headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
  });
}

// ---- Image attach: recognise the product in a customer photo, then match
// it against the real catalogue. The image is processed in-request only —
// it is never stored anywhere. ----
const IMAGE_MIME_OK = ["image/jpeg", "image/png", "image/webp"];
const IMAGE_B64_MAX = 1_500_000; // ~1.1 MB decoded; client resizes well below this
const imageHits = new Map<string, number[]>();

function imageRateOk(req: Request): boolean {
  const ip = (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
  const now = Date.now();
  const recent = (imageHits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (recent.length >= 12) return false;
  recent.push(now);
  imageHits.set(ip, recent);
  if (imageHits.size > 5000) imageHits.clear();
  return true;
}

async function callGeminiText(
  key: string,
  messages: any[],
  maxTokens: number,
): Promise<string | null> {
  try {
    const resp = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gemini-3-flash-preview",
          messages,
          stream: false,
          temperature: 0.7,
          max_tokens: maxTokens,
          reasoning_effort: "low",
        }),
      },
    );
    if (!resp.ok) {
      console.error("Gemini image-path error:", resp.status, await resp.text());
      return null;
    }
    const data = await resp.json();
    const text = data?.choices?.[0]?.message?.content;
    return typeof text === "string" && text.trim() ? text.trim() : null;
  } catch (e) {
    console.error("Gemini image-path failed:", e);
    return null;
  }
}

/** Catalogue search ranked by how well name/category match the photo terms. */
async function searchProductsRanked(terms: string[]) {
  const clean = terms
    .map((t) => t.toLowerCase().replace(/[^a-z0-9 -]/g, "").trim())
    .filter((t) => t.length > 2)
    .slice(0, 6);
  if (clean.length === 0) return [];
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const words = Array.from(new Set(clean.flatMap((t) => t.split(/\s+/)))).filter((w) => w.length > 2);
  const orConditions = words.flatMap((w) => [
    `name.ilike.%${w}%`,
    `category.ilike.%${w}%`,
  ]).join(",");
  const { data, error } = await supabase
    .from("products")
    .select("name, price, discount_price, category, stock, slug, description")
    .or(orConditions)
    .limit(80);
  if (error) {
    console.error("Ranked product search error:", error);
    return [];
  }
  const mainTerm = clean[0];
  return (data || [])
    .map((p: any) => {
      const name = String(p.name || "").toLowerCase();
      const cat = String(p.category || "").toLowerCase();
      let score = 0;
      if (name.includes(mainTerm)) score += 10;
      for (const t of clean) {
        if (name.includes(t)) score += 4;
        if (cat.includes(t)) score += 2;
      }
      for (const w of words) if (name.includes(w)) score += 1;
      if (p.stock > 0) score += 1;
      return { p, score };
    })
    .filter((x: any) => x.score >= 4)
    .sort((a: any, b: any) => b.score - a.score)
    .slice(0, 6)
    .map((x: any) => x.p);
}

async function handleImageMessage(
  req: Request,
  messages: any[],
  image: any,
  geminiKey: string | undefined,
): Promise<Response> {
  const mime = String(image?.mimeType || "");
  const data = String(image?.data || "").replace(/\s/g, "");
  if (!IMAGE_MIME_OK.includes(mime) || !data || data.length > IMAGE_B64_MAX ||
      !/^[A-Za-z0-9+/=]+$/.test(data)) {
    return sseTextReply("দুঃখিত, ছবিটা ঠিকমতো পাইনি। আরেকবার একটা পরিষ্কার ছবি পাঠাবেন? JPG বা PNG হলে ভালো হয়।");
  }
  if (!imageRateOk(req)) {
    return sseTextReply("একটু ধীরে পাঠান তো — অনেকগুলো ছবি একসাথে এসেছে। মিনিটখানেক পরে আবার চেষ্টা করুন, কিংবা লিখে বলুন কী খুঁজছেন।");
  }
  if (!geminiKey) {
    return sseTextReply("দুঃখিত, এই মুহূর্তে ছবি দেখার সুবিধাটা চালু নেই। প্রোডাক্টটার নাম লিখে বলুন, আমি খুঁজে দেখিয়ে দিচ্ছি।");
  }

  const lastUser = [...messages].reverse().find((m: any) => m.role === "user");
  const caption = String(lastUser?.content || "").trim();

  // 1) Vision: what product is in the photo?
  const visionRaw = await callGeminiText(geminiKey, [
    {
      role: "user",
      content: [
        {
          type: "text",
          text: `Look at this photo a Bangladeshi online-shop customer sent. Identify the main sellable product in it (clothing, bag, shoe, gadget, home item, jewellery etc.). Never identify any person. Reply with ONLY a JSON object, no markdown:\n{"isProduct": true/false, "typeEn": "main product type in English, 1-3 words, e.g. hoodie / ladies hand bag / running shoe", "searchTerms": ["2-4 short English catalogue search phrases, most specific first, e.g. zipper hoodie, hoodie, winter hoodie"], "colorEn": "main colour in English or empty", "audience": "men/women/kids/baby/unisex/unknown", "descBn": "one short Bengali phrase describing it, e.g. মেয়েদের লাল জিপার হুডি"}\nIf there is no sellable product, set isProduct false and leave the rest empty.`,
        },
        { type: "image_url", image_url: { url: `data:${mime};base64,${data}` } },
      ],
    },
  ], 600);

  let seen: any = null;
  if (visionRaw) {
    try {
      seen = JSON.parse(visionRaw.replace(/```json|```/g, "").trim());
    } catch {
      const m = visionRaw.match(/\{[\s\S]*\}/);
      if (m) { try { seen = JSON.parse(m[0]); } catch { /* fall through */ } }
    }
  }
  if (!seen) {
    return sseTextReply("ছবিটা দেখলাম, কিন্তু ঠিক বুঝতে পারলাম না। আরেকটু পরিষ্কার ছবি পাঠাবেন? নাহলে প্রোডাক্টটার নাম লিখে বলুন, খুঁজে দিচ্ছি।");
  }
  if (!seen.isProduct) {
    return sseTextReply("এই ছবিতে বিক্রির মতো কোনো প্রোডাক্ট দেখতে পেলাম না তো। যে জিনিসটা কিনতে চান, সেটার ছবি পাঠান — আমাদের কাছে আছে কিনা দেখে বলছি।");
  }

  // 2) Match against the real catalogue (sell prices only, never base price).
  const terms: string[] = Array.isArray(seen.searchTerms) && seen.searchTerms.length
    ? seen.searchTerms.map(String)
    : [String(seen.typeEn || "")];
  if (seen.colorEn) terms.push(String(seen.colorEn));
  let products = await searchProductsRanked(terms);
  const exactish = products.length > 0 &&
    String(products[0].name).toLowerCase().includes(String(seen.typeEn || "").toLowerCase().split(/\s+/).pop() || "\u0000");
  if (products.length === 0 && seen.typeEn) {
    products = await searchProductsRanked([String(seen.typeEn).split(/\s+/).pop() || ""]);
  }
  const shown = products.slice(0, 3);

  const productLines = shown.map((p: any) => {
    const price = p.discount_price ? `~~৳${p.price}~~ ৳${p.discount_price}` : `৳${p.price}`;
    return `• **${p.name}** — ${price} | ${p.stock > 0 ? "স্টকে আছে" : "স্টক শেষ"} | Link: /product/${p.slug}`;
  }).join("\n");

  // 3) Human-like short Bengali reply grounded only in the matched rows.
  const history = messages
    .filter((m: any) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-6)
    .map((m: any) => ({ role: m.role, content: m.content.slice(0, 600) }));
  const instruction = `কাস্টমার একটা ছবি পাঠিয়েছে${caption ? `, সাথে লিখেছে: "${caption}"` : ""}। ছবিতে আছে: ${seen.descBn || seen.typeEn} (ধরন: ${seen.typeEn}, রঙ: ${seen.colorEn || "অজানা"}, কার জন্য: ${seen.audience || "unknown"})।
${shown.length > 0
    ? `আমাদের ক্যাটালগে মিল পাওয়া প্রোডাক্ট (শুধু এগুলোই সত্য, দাম হুবহু এখান থেকে):\n${productLines}\n${exactish ? "এগুলো ছবির জিনিসটারই ধরনের — সেটা স্বাভাবিকভাবে বলো।" : "হুবহু একই জিনিসটা নেই, এগুলো কাছাকাছি বিকল্প — সেটা সৎভাবে বলো, হুবহু বলে চালাবে না।"}`
    : "আমাদের ক্যাটালগে এই ধরনের কিছু পাওয়া যায়নি। সৎভাবে বলো যে এটা আমাদের কাছে নেই, আর জিজ্ঞেস করো অন্য কিছু দেখবে কিনা। কোনো প্রোডাক্ট/দাম বানাবে না।"}
উত্তরটা ছোট রাখো — ২-৩টা বাক্য, মানুষের মুখের ভাষায়, যেমন "আচ্ছা, এই ধরনের হুডি আমাদের কাছে আছে।" প্রোডাক্ট দেখালে প্রতিটার নাম আর দাম বলে শেষে [নাম](/product/slug) আকারে লিংক দাও যাতে কার্ড আসে। শেষে একটা ছোট প্রশ্ন করতে পারো। সালাম দিয়ে শুরু করবে না।`;

  let reply = await callGeminiText(geminiKey, [
    { role: "system", content: SYSTEM_PROMPT },
    ...history,
    { role: "user", content: instruction },
  ], 900);

  if (!reply) {
    reply = shown.length > 0
      ? `আচ্ছা, ছবির ${seen.descBn || "জিনিসটার"} ধরনের এগুলো আমাদের কাছে আছে:\n\n${productLines}\n\nকোনটা পছন্দ হলো? চাইলে আমিই অর্ডারটা করে দিই।`
      : `দুঃখিত, ছবির ${seen.descBn || "জিনিসটা"} আমাদের কাছে এই মুহূর্তে নেই। অন্য কিছু দেখবেন? নাম লিখে বললেই খুঁজে দেখিয়ে দিচ্ছি।`;
  }
  // Guarantee product cards: append any shown product link the model omitted.
  const missing = shown.filter((p: any) => !reply!.includes(`/product/${p.slug}`));
  if (missing.length > 0) {
    reply += "\n\n" + missing.map((p: any) => `[${p.name}](/product/${p.slug})`).join("\n");
  }
  return sseTextReply(reply);
}

const CATEGORY_OVERVIEW_BN =
  "ছেলেদের পোশাক, মেয়েদের পোশাক, জেন্টস উইন্টার, লেডিস উইন্টার, কিডস উইন্টার, বেবি কালেকশন, কাপল/কম্বো সেট, ব্যাগ কালেকশন, হোম অ্যান্ড ডেকোর, ইলেকট্রনিক্স এবং গ্যাজেট, জুয়েলারি";
const CATEGORY_OVERVIEW_EN =
  "Boys' & Girls' Fashion, Gents & Ladies Winter, Kids Winter, Baby Collection, Couple/Combo Sets, Bags, Home & Decor, Electronics & Gadgets, Jewellery";

/**
 * Deterministic shop-assistant reply used when no AI provider key is
 * configured (or the provider fails). Answers from real store facts and
 * live product search results — never shows a raw config error to shoppers.
 */
async function buildFallbackReply(
  messages: any[],
  products: any[],
  resellerContext: string,
): Promise<string> {
  const lastUser = [...messages].reverse().find((m: any) => m.role === "user");
  const text = String(lastUser?.content || "");
  const lower = text.toLowerCase();
  const bn = /[\u0980-\u09FF]/.test(text);
  const has = (...words: string[]) => words.some((w) => lower.includes(w));

  const productList = products.slice(0, 3).map((p: any) => {
    const price = p.discount_price ? `~~৳${p.price}~~ **৳${p.discount_price}**` : `**৳${p.price}**`;
    return `• **${p.name}** — ${price} (${p.stock > 0 ? (bn ? "স্টকে আছে" : "In Stock") : (bn ? "স্টক শেষ" : "Out of Stock")})\n  /product/${p.slug}`;
  }).join("\n");

  if (resellerContext && resellerContext.includes("AUTHENTICATED RESELLER DATA")) {
    const lines = resellerContext
      .split("\n")
      .filter((l: string) => /commission|balance|Withdrawn|entries/i.test(l))
      .join("\n");
    return bn
      ? `আপনার রিসেলার অ্যাকাউন্টের সারাংশ:\n${lines}\n\nবিস্তারিত দেখতে রিসেলার ড্যাশবোর্ডে যান।`
      : `Here's your reseller summary:\n${lines}\n\nSee your reseller dashboard for details.`;
  }

  if (has("ডেলিভারি", "delivery", "শিপিং", "shipping", "কুরিয়ার", "courier", "চার্জ")) {
    return bn
      ? "🚚 **ডেলিভারি তথ্য:** ঢাকা সিটি ৳৭০, সাব ঢাকা ৳১০০, ঢাকার বাইরে ৳১২০। সারাদেশে ২–৫ কর্মদিবসে ডেলিভারি পৌঁছে যায়। পেমেন্ট ক্যাশ অন ডেলিভারি — পণ্য হাতে পেয়ে টাকা দেবেন।"
      : "🚚 **Delivery info:** Dhaka city ৳70, sub-Dhaka ৳100, outside Dhaka ৳120. Delivery takes 2–5 working days anywhere in Bangladesh. Pay cash when your product arrives.";
  }
  if (has("পেমেন্ট", "payment", "বিকাশ", "bkash", "নগদ", "nagad", "ক্যাশ", "cash")) {
    return bn
      ? "💳 **পেমেন্ট:** ক্যাশ অন ডেলিভারি (পণ্য হাতে পেয়ে টাকা), bKash ও Nagad — তিনভাবেই পেমেন্ট করা যায়। অর্ডারের সময় যেটা সুবিধা সেটা বেছে নিন।"
      : "💳 **Payment:** Cash on Delivery, bKash and Nagad are all accepted. Choose whichever suits you at checkout.";
  }
  if (has("রিটার্ন", "return", "ফেরত", "refund", "বদল")) {
    return bn
      ? "↩️ **রিটার্ন পলিসি:** পণ্য ব্যবহার না করা হলে ও মূল প্যাকেজিং ঠিক থাকলে ৭ দিনের মধ্যে সহজ রিটার্ন করা যায়। বিস্তারিত: /return-policy"
      : "↩️ **Return policy:** Unused items in original packaging can be returned within 7 days. Details: /return-policy";
  }
  if (has("ট্র্যাক", "track", "অর্ডার কোথায়", "order status", "tracking")) {
    return bn
      ? "📦 অর্ডার ট্র্যাক করতে /track-order পেজে যান এবং অর্ডারের সময় পাওয়া Tracking ID টি দিন — লাইভ স্ট্যাটাস দেখতে পাবেন।"
      : "📦 To track your order, go to /track-order and enter the Tracking ID from your order — you'll see the live status.";
  }
  if (has("রিসেলার", "reseller", "কমিশন", "commission", "বিজনেস", "business")) {
    return bn
      ? "🏪 **রিসেলার প্রোগ্রাম:** সম্পূর্ণ ফ্রি রেজিস্ট্রেশন করে নিজের শপ লিংক দিয়ে পণ্য বিক্রি করে কমিশন আয় করতে পারবেন — কোনো ইনভেস্টমেন্ট লাগে না। শুরু করুন: /become-reseller"
      : "🏪 **Reseller program:** Register free, get your own shop link and earn commission on every sale — no investment needed. Start here: /become-reseller";
  }
  if (has("কী কী", "কি কি", "কী পাওয়া", "কি পাওয়া", "ক্যাটাগরি", "categor", "কী ধরনের পণ্য", "what products", "what do you sell")) {
    return bn
      ? `🛍️ Mega Multi Shop-এ ১৩টি ক্যাটাগরিতে ৯,৩০০+ পণ্য পাওয়া যায়:\n${CATEGORY_OVERVIEW_BN}।\n\nকোন ক্যাটাগরির পণ্য দেখতে চান? নাম লিখলেই দামসহ দেখিয়ে দিচ্ছি। সব পণ্য দেখুন: /products`
      : `🛍️ Mega Multi Shop has 9,500+ products across 13 categories:\n${CATEGORY_OVERVIEW_EN}.\n\nTell me a category or product name and I'll show prices. Browse all: /products`;
  }
  if (products.length > 0) {
    return bn
      ? `দেখুন তো, এগুলো কেমন লাগে:\n\n${productList}\n\nকোনটা পছন্দ হলো? চাইলে আমিই অর্ডারটা করে দিই।`
      : `Have a look at these:\n\n${productList}\n\nWhich one do you like? I can place the order for you.`;
  }
  if (has("পণ্য", "product", "আছে", "পাওয়া যায়", "sell", "buy", "কিনতে", "দাম", "দেখান", "show")) {
    return bn
      ? `দুঃখিত, ঠিক এই নামে কোনো পণ্য খুঁজে পাইনি। তবে আমাদের ক্যাটাগরিগুলো দেখুন:\n${CATEGORY_OVERVIEW_BN}।\n\nসব পণ্য দেখুন: /products — অথবা অন্য নামে লিখে আবার চেষ্টা করুন।`
      : `Sorry, I couldn't find a product with that exact name. Browse our categories:\n${CATEGORY_OVERVIEW_EN}.\n\nSee everything at /products — or try another name.`;
  }
  const trimmed = text.trim().replace(/[।.!?]+$/, "");
  if (["না", "লাগবে না", "দরকার নেই", "পরে", "no", "nope", "not now"].includes(trimmed.toLowerCase())) {
    return bn
      ? "আচ্ছা ঠিক আছে, কোনো চাপ নেই। পরে কিছু লাগলে বলবেন, আমি দেখিয়ে দেব।"
      : "No problem at all, no pressure. Just tell me whenever you need something.";
  }
  if (has("হ্যালো", "hello", "hi", "সালাম", "আসসালামু", "hey")) {
    return bn
      ? "আসসালামু আলাইকুম! বলুন তো, আজ কী খুঁজছেন?"
      : "Hello! What are you looking for today?";
  }
  return bn
    ? "বলুন তো, কী খুঁজছেন? যেমন 'হুডি দেখান' লিখলেই দামসহ দেখিয়ে দিচ্ছি।"
    : "Tell me what you're looking for — say 'show me hoodies' and I'll show them with prices.";
}

/** Make a written reply safe to read aloud: drop markdown, links, emojis. */
function stripForSpeech(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\/product\/\S+/g, "")
    .replace(/[*_#`>~|•]/g, "")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500);
}

// Appended to the system prompt only when the client is in voice mode:
// the reply is spoken aloud by TTS, so it must read like speech, not text.
const VOICE_STYLE_INSTRUCTION = `

--- VOICE MODE ---
কাস্টমার ভয়েসে কথা বলছে, তোমার উত্তরটা জোরে পড়ে শোনানো হবে। তাই:
- সর্বোচ্চ ১–২টা ছোট বাক্য, মোটামুটি ২৫ শব্দের মধ্যে। এর বেশি বললে মানুষ বিরক্ত হয়।
- ঠিক যেভাবে মানুষ ফোনে কথা বলে সেভাবে বলো। মাঝে মাঝে "আচ্ছা", "বুঝলাম" চলবে।
- মার্কডাউন, বুলেট, ইমোজি, লিংক মুখে বলবে না। প্রোডাক্ট বললে নাম আর দামটা কথায় বলো, যেমন "দাম মাত্র চারশো ত্রিশ টাকা"। সর্বোচ্চ ২টা প্রোডাক্ট।
- প্রোডাক্টের লিংক দিতে চাইলে একদম শেষে [নাম](/product/slug) আকারে দাও — অ্যাপ ওটা কার্ড বানিয়ে দেখাবে, মুখে পড়বে না।
- আবার সালাম দিয়ে শুরু করবে না। কাস্টমার "না" বললে এক লাইনে হেসে ছেড়ে দাও।
- একবারে একটাই প্রশ্ন।
- গলায় অনুভূতি থাকবে: ভালো খবরে উচ্ছ্বাস, দাম বলার সময় আত্মবিশ্বাস, কাস্টমার দ্বিধায় থাকলে নরম আশ্বাস। একঘেয়ে সুরে পড়বে না।
- মাঝে মাঝে ছোট্ট প্রতিক্রিয়া দিয়ে শুরু করো: "হুম...", "ও আচ্ছা", "বুঝলাম" — তারপর আসল কথা। সবসময় না।
--- END VOICE MODE ---`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages, context, voice, image } = await req.json();
    const voiceMode = voice === true;
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");

    // Photo attach: recognise + catalogue-match, separate from text/voice.
    if (image) {
      return await handleImageMessage(req, Array.isArray(messages) ? messages : [], image, GEMINI_API_KEY);
    }
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");

    // Search products if the message suggests product interest
    const searchQuery = extractSearchTerms(messages);
    let productContext = "";
    let foundProducts: any[] = [];
    if (searchQuery) {
      const products = await searchProducts(searchQuery);
      foundProducts = products;
      if (products.length > 0) {
        productContext = "\n\n--- REAL PRODUCT DATA FROM DATABASE ---\n" +
          products.map((p: any) => {
            const price = p.discount_price 
              ? `~~৳${p.price}~~ ৳${p.discount_price}` 
              : `৳${p.price}`;
            const details = String(p.description || "")
              .replace(/<[^>]*>/g, " ")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 220);
            return `• **${p.name}** — ${price} | Category: ${p.category} | Stock: ${p.stock > 0 ? "In Stock" : "Out of Stock"} | Link: /product/${p.slug}${details ? ` | Details: ${details}` : ""}`;
          }).join("\n") +
          "\n--- END PRODUCT DATA ---\nUse this data to answer the user's query. Show product names, prices, and links. Material/quality points may ONLY come from the Details text above — never invent them.";
      }
    }

    // Reseller context: only when client asks for it AND user is authenticated as reseller
    let resellerContext = "";
    if (context === "reseller") {
      const userId = await getUserIdFromAuth(req);
      if (userId) {
        resellerContext = await fetchResellerContext(userId);
      } else {
        resellerContext = "\n\nNote: User asked about reseller data but is not signed in. Politely ask them to log in to their reseller account.";
      }
    }

    const systemMsg = SYSTEM_PROMPT + productContext + resellerContext +
      (voiceMode ? VOICE_STYLE_INSTRUCTION : "");

    // Provider: owner's own Gemini key first (free tier), legacy Lovable
    // gateway second. With neither — or on any provider failure — answer
    // from real store data instead of showing shoppers a config error.
    const provider = GEMINI_API_KEY
      ? {
          url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
          key: GEMINI_API_KEY,
          model: "gemini-3-flash-preview",
        }
      : LOVABLE_API_KEY
      ? {
          url: "https://ai.gateway.lovable.dev/v1/chat/completions",
          key: LOVABLE_API_KEY,
          model: "google/gemini-3-flash-preview",
        }
      : null;

    if (!provider) {
      const fallback = await buildFallbackReply(messages, foundProducts, resellerContext);
      return sseTextReply(voiceMode ? stripForSpeech(fallback) : fallback);
    }

    const response = await fetch(provider.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${provider.key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: provider.model,
        messages: [
          { role: "system", content: systemMsg },
          ...messages,
        ],
        stream: true,
        temperature: 0.85,
        max_tokens: voiceMode ? 900 : 1400,
        reasoning_effort: "low",
      }),
    });

    if (!response.ok) {
      const t = await response.text();
      console.error("AI provider error:", response.status, t);
      const fallback = await buildFallbackReply(messages, foundProducts, resellerContext);
      return sseTextReply(voiceMode ? stripForSpeech(fallback) : fallback);
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("chat error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
