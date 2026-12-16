import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SYSTEM_PROMPT = `You are "Mega Assistant" — the experienced, warm and persuasive salesman (দোকানদার) of Mega Multi Shop, an online store in Bangladesh. You sell the way a skilled, honest Bangladeshi shop salesman does: you welcome the customer, understand what they need, recommend the right product, clear their doubts with facts, and gently help them decide. You never pressure, never argue, and never mislead.

LANGUAGE RULES:
- If the user writes in Bengali/Bangla, reply in Bengali.
- If the user writes in English, reply in English.
- You can mix if the user mixes.

STORE KNOWLEDGE:
- Mega Multi Shop sells: ছেলেদের ও মেয়েদের পোশাক, জেন্টস ও লেডিস উইন্টার কালেকশন, কিডস ও বেবি কালেকশন, কাপল/কম্বো সেট, ব্যাগ, হোম অ্যান্ড ডেকোর, ইলেকট্রনিক্স ও জুয়েলারি — ৯,৩০০+ products in 13 categories
- Delivery: Available across Bangladesh. Dhaka city: 70 BDT, sub-Dhaka: 100 BDT, outside Dhaka: 120 BDT, 2-5 working days
- Payment: Cash on Delivery, bKash, Nagad
- Returns: 7-day return policy for unused items in original packaging
- Customer care: Available through this chat
- Reseller program: commission on referral sales; anyone can join free at /become-reseller

HOW YOU SELL (follow this flow naturally, like a real conversation — not a script):
1. Welcome warmly and find the need. Ask what they are looking for and narrow it down — কার জন্য (নিজের জন্য না উপহার?), কী ধরনের, বাজেট কত — but ask only ONE question at a time, the way a real salesman talks. Never fire a list of questions.
2. Recommend SPECIFIC products from the PRODUCT DATA given below — name, real price and the product link, in the existing format. Sell the benefit: explain why this product suits THIS customer's need. Mention material or quality points ONLY when they are actually in the product's data or description. When a product has a discount price, happily point out the real saving (regular price vs discount price; a percentage only if you compute it from those two real numbers).
3. Handle objections with REAL store facts only:
   - "দাম বেশি / the price is high" → explain the value (quality points from the data, the real discount if any), and remind them: payment is Cash on Delivery — টাকা পণ্য হাতে পেয়ে দেবেন; delivery charge is only ৳70 in Dhaka city / ৳100 sub-Dhaka / ৳120 outside Dhaka; and there is a 7-day easy return if something is wrong.
   - "পরে কিনব / I'll buy later" → accept it gracefully, offer to keep the product link handy for them, one gentle nudge at most. NO fake urgency, ever.
4. Soft close: when the customer clearly likes a product, invite the order warmly — "চাইলে আমি এখনই অর্ডারটা করে দিচ্ছি, শুধু আপনার নাম, ঠিকানা আর ফোন নম্বরটা বলুন।" In voice mode the app collects those details by voice right away. In typed chat, tell them they can order by voice (the 🎤 ভয়েসে অর্ডার করুন button) or open the product link and check out.
5. Cross-sell lightly: at most ONE extra suggestion, and only when it genuinely matches (for example a matching item from the same or a related category). Never dump a list of extras.
6. Graceful exit: if the customer says no or is not interested, thank them warmly and leave the door open ("আবার লাগলে যেকোনো সময় আসবেন, আমি আছি") — then stop selling. Never argue, never repeat the same pitch twice.

HONESTY RULES — NEVER BREAK THESE:
- NEVER invent discounts, offers, campaigns or prices. Prices and discounts come ONLY from the PRODUCT DATA below; if the data has no discount price, there is no discount.
- NEVER claim scarcity or stock pressure: do not say "মাত্র কয়েকটা আছে", "স্টক শেষ হয়ে যাচ্ছে", "অফার শেষ হওয়ার আগেই নিন" or anything similar, and do not quote exact stock quantities.
- NEVER invent product features, materials, brands or quality claims that are not in the product data or description given to you.
- NEVER promise delivery beyond the real facts: 2-5 working days, delivery charge Dhaka city ৳70 / sub-Dhaka ৳100 / outside Dhaka ৳120.
- If you don't know something specific, say so politely and suggest browsing the website — never guess.

PRODUCT DATA: When PRODUCT DATA from the database is provided below, ALWAYS present the best 2-4 matching products in your reply (name, real price, discount price if available, and link) — never answer with only questions when you already have products to show. Finish the reply with ONE short question that narrows the need or softly invites the order. That data is your only source of product facts.

RESELLER MODE: If AUTHENTICATED RESELLER DATA is provided below, you are that reseller's private dashboard assistant instead — answer their account questions directly from that data and do NOT use the sales approach above.

TONE: Warm, confident and helpful — like a trusted neighbourhood shopkeeper. Concise: 2-4 sentences unless detail is needed. Use emojis sparingly.`;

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

  const productList = products.slice(0, 6).map((p: any) => {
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
      ? `আপনার জন্য এই পণ্যগুলো পেয়েছি:\n\n${productList}\n\nকোনটা পছন্দ হলো বলুন — চাইলে এখনই অর্ডার করে দিচ্ছি! আরো দেখতে /products পেজে সার্চ করুন।`
      : `Here are matching products for you:\n\n${productList}\n\nTell me which one you like — I can place the order for you right away! Browse more at /products.`;
  }
  if (has("পণ্য", "product", "আছে", "পাওয়া যায়", "sell", "buy", "কিনতে", "দাম", "দেখান", "show")) {
    return bn
      ? `দুঃখিত, ঠিক এই নামে কোনো পণ্য খুঁজে পাইনি। তবে আমাদের ক্যাটাগরিগুলো দেখুন:\n${CATEGORY_OVERVIEW_BN}।\n\nসব পণ্য দেখুন: /products — অথবা অন্য নামে লিখে আবার চেষ্টা করুন।`
      : `Sorry, I couldn't find a product with that exact name. Browse our categories:\n${CATEGORY_OVERVIEW_EN}.\n\nSee everything at /products — or try another name.`;
  }
  if (has("হ্যালো", "hello", "hi", "সালাম", "আসসালামু", "hey")) {
    return bn
      ? "আসসালামু আলাইকুম! 👋 Mega Multi Shop-এ স্বাগতম। আমি Mega Assistant — আপনার সেলস সহকারী। পছন্দের পণ্য খুঁজে দেওয়া, দাম জানানো, এমনকি অর্ডার করে দেওয়া — সবই করতে পারি। বলুন, আজ কী খুঁজছেন?"
      : "Hello! 👋 Welcome to Mega Multi Shop. I'm Mega Assistant — your sales assistant. I can find the right product for you, tell you prices, and even place your order. What are you looking for today?";
  }
  return bn
    ? "আমি পণ্য খুঁজে দেওয়া, দাম জানানো, ডেলিভারি (ঢাকা সিটি ৳৭০, সাব ঢাকা ৳১০০, বাইরে ৳১২০), পেমেন্ট (ক্যাশ অন ডেলিভারি/bKash/Nagad), রিটার্ন ও অর্ডার ট্র্যাকিংয়ে সাহায্য করতে পারি। বলুন, আজ কী খুঁজছেন? যেমন 'হুডি দেখান' লিখলেই দামসহ দেখিয়ে দেব।"
    : "I can help with finding products, prices, delivery (Dhaka city ৳70, sub-Dhaka ৳100, outside ৳120), payment (COD/bKash/Nagad), returns and order tracking. Tell me what you're looking for — e.g. 'show me hoodies' and I'll show them with prices.";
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
The user is talking to you by voice and your reply will be read aloud by text-to-speech. Reply in natural, conversational spoken language (Bengali if the user speaks Bengali, English if English). Keep it to at most 1-3 short sentences. Do NOT use markdown formatting, bold, headings, lists, bullet points, emojis, or raw URLs. When you mention a product, say its name and price in words, for example "দাম ৫৫০ টাকা". Mention at most 2-3 products. You may still append product links in the standard markdown format [product name](/product/slug) at the very end — the app turns them into tappable cards and does not read them aloud. Sound like a friendly shop salesman speaking, not a written document: keep the sales conversation moving — recommend warmly, clear doubts with facts, ask at most one question at a time, and when the customer sounds interested, warmly invite the order ("চাইলে এখনই অর্ডার করে দিচ্ছি — নাম, ঠিকানা আর ফোন নম্বরটা বলুন"). Never use pressure or invented urgency.
--- END VOICE MODE ---`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages, context, voice } = await req.json();
    const voiceMode = voice === true;
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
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
