#!/usr/bin/env node
/**
 * SEO U5: prerender shells.
 *
 * Runs AFTER `vite build` (see package.json "build"). For each public
 * route below it writes dist/<route>/index.html = the built SPA shell
 * with that route's real <title>, meta description, canonical + OG/Twitter
 * tags, and a static content block inside #root (one <h1> + factual
 * paragraphs taken from the actual page components). Non-JS crawlers and
 * AI bots see real content; React boots from the same script tags and
 * replaces #root exactly as before — no app behaviour changes.
 *
 * All copy is copied from the page sources (src/pages/*.tsx) or from
 * verified shop facts — nothing is invented here.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");
const SITE_URL = "https://megamultishop.vercel.app";
const SITE_NAME = "Mega Multi Shop";

/** Mirror of the runtime SEO component's title composition. */
const fullTitle = (t) => (t.includes(SITE_NAME) ? t : `${t} | ${SITE_NAME}`);
/** Mirror of the runtime SEO component's description truncation. */
const desc160 = (d) => d.slice(0, 160);

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const h1 = (t) => `<h1>${esc(t)}</h1>`;
const p = (t) => `<p>${esc(t)}</p>`;
const h2p = (h, t) => `<h2>${esc(h)}</h2><p>${esc(t)}</p>`;

const CATEGORY_GROUPS =
  "জেন্টস উইন্টার, লেডিস উইন্টার, কিডস উইন্টার, ছেলেদের পোশাক, মেয়েদের পোশাক, বেবি কালেকশন, হোম অ্যান্ড ডেকোর, ইলেকট্রনিক্স এবং গ্যাজেট, জুয়েলারি এন্ড এক্সেসরিজ, কাপল এন্ড কম্বো, সিজোনাল প্রোডাক্ট, অন্যান্য ক্যাটেগরি ও ব্যাগ কালেকশন";

const ROUTES = [
  {
    path: "/",
    title: "Mega Multi Shop - Bangladesh's Premier Online Marketplace",
    description:
      "Shop thousands of products at best prices in Bangladesh. Electronics, Fashion, Beauty & more with fast delivery and Cash on Delivery. Hotline: 01623-334842.",
    body:
      h1("Mega Multi Shop — বাংলাদেশের অনলাইন শপিং মার্কেটপ্লেস") +
      p(
        "Mega Multi Shop বাংলাদেশের একটি অনলাইন শপিং মার্কেটপ্লেস — এখানে ৯,৩০০+ প্রোডাক্ট পাওয়া যায়। সারা দেশে ক্যাশ অন ডেলিভারি সুবিধা রয়েছে; ডেলিভারি চার্জ ঢাকা সিটি ৳৭০, সাব ঢাকা ৳১০০ ও ঢাকার বাইরে ৳১২০, ডেলিভারির সময় ২–৫ কর্মদিবস।"
      ) +
      `<h2>ক্যাটাগরি অনুযায়ী কেনাকাটা</h2>` +
      p(
        `দোকানে ১৩টি ক্যাটাগরি গ্রুপ ও ১০৭টি সাব-ক্যাটাগরি রয়েছে: ${CATEGORY_GROUPS}। পেমেন্ট করা যায় ক্যাশ অন ডেলিভারি, বিকাশ, নগদ ও ব্যাংক ট্রান্সফারে; পণ্য রিটার্ন করা যায় ৭ দিনের মধ্যে।`
      ),
  },
  {
    path: "/products",
    title: fullTitle("All Products — Shop online in Bangladesh"),
    description:
      "Shop thousands of products at best prices in Bangladesh. Electronics, Fashion, Beauty & more with fast delivery and Cash on Delivery. Hotline: 01623-334842.",
    body:
      h1("All Products") +
      p(
        "Mega Multi Shop-এর সব প্রোডাক্ট এক জায়গায় — ৯,৩০০+ প্রোডাক্ট, ১৩টি ক্যাটাগরি গ্রুপ ও ১০৭টি সাব-ক্যাটাগরি। ক্যাটাগরি, দাম, সাইজ ও রেটিং দিয়ে ফিল্টার করে পছন্দের পণ্য খুঁজুন।"
      ) +
      p(
        "প্রতিটি অর্ডারে ক্যাশ অন ডেলিভারি সুবিধা রয়েছে। ডেলিভারি চার্জ ঢাকা সিটি ৳৭০, সাব ঢাকা ৳১০০ ও ঢাকার বাইরে ৳১২০; ডেলিভারির সময় ২–৫ কর্মদিবস।"
      ),
  },
  {
    path: "/categories",
    title: fullTitle("প্রোডাক্ট — সব ক্যাটাগরি"),
    description:
      "Mega Multi Shop-এর সব ক্যাটাগরি ও সাব-ক্যাটাগরি এক জায়গায় — পছন্দের ক্যাটাগরি বেছে নিয়ে সেরা দামে কিনুন, ক্যাশ অন ডেলিভারিসহ সারা বাংলাদেশে।",
    body:
      h1("প্রোডাক্ট — সব ক্যাটাগরি") +
      p(
        `Mega Multi Shop-এর ১৩টি ক্যাটাগরি গ্রুপ ও ১০৭টি সাব-ক্যাটাগরি: ${CATEGORY_GROUPS}। পছন্দের সাব-ক্যাটাগরি বেছে নিলেই সেই ক্যাটাগরির সব প্রোডাক্ট দেখা যাবে।`
      ) +
      p(
        "প্রতিটি অর্ডারে ক্যাশ অন ডেলিভারি সুবিধা রয়েছে। ডেলিভারি চার্জ ঢাকা সিটি ৳৭০, সাব ঢাকা ৳১০০ ও ঢাকার বাইরে ৳১২০; ডেলিভারির সময় ২–৫ কর্মদিবস।"
      ),
  },
  {
    path: "/brands",
    title: fullTitle("সব ব্র্যান্ড — Brands"),
    description:
      "Mega Multi Shop-এ পাওয়া যাচ্ছে এমন সব ব্র্যান্ডের প্রোডাক্ট কিনুন সেরা দামে, ক্যাশ অন ডেলিভারিসহ সারা বাংলাদেশে।",
    body:
      h1("সব ব্র্যান্ড") +
      p(
        "Mega Multi Shop-এ পাওয়া যাচ্ছে এমন সব ব্র্যান্ডের প্রোডাক্ট এখানে একসাথে দেখুন — পছন্দের ব্র্যান্ড বেছে নিয়ে সেরা দামে কিনুন, ক্যাশ অন ডেলিভারিসহ সারা বাংলাদেশে।"
      ),
  },
  {
    path: "/become-reseller",
    title: "Mega Multi Shop - Bangladesh's Premier Online Marketplace",
    description:
      "Mega Multi Shop-এর রিসেলার হিসেবে যোগ দিন — রেফারেল লিংকের মাধ্যমে প্রতিটি অর্ডারে ১০% কমিশন পান। আবেদন জমা দিন, অ্যাডমিন রিভিউ করে অনুমোদন দিলেই ড্যাশবোর্ড চালু হবে।",
    body:
      h1("রিসেলার হিসেবে যোগ দিন") +
      p(
        "রেফারেল লিংকের মাধ্যমে প্রতিটি অর্ডারে ১০% কমিশন পান! আবেদন জমা দিন — অ্যাডমিন রিভিউ করে অনুমোদন দিলেই ড্যাশবোর্ড চালু হবে।"
      ) +
      p(
        "রেজিস্ট্রেশন করলেই নিজের দোকান খুলে আমাদের পণ্য নিজের দামে বিক্রি করে কমিশন আয় করতে পারবেন। আপনার দোকানের আলাদা পেজ ও ড্যাশবোর্ড পাবেন।"
      ),
  },
  {
    path: "/about",
    title: fullTitle("আমাদের সম্পর্কে — About Us"),
    description:
      "Mega Multi Shop সম্পর্কে জানুন — সাশ্রয়ী দামে মানসম্মত প্রোডাক্ট, দ্রুত ডেলিভারি ও ক্যাশ অন ডেলিভারি সুবিধা সারা বাংলাদেশে।",
    body:
      h1("আমাদের সম্পর্কে") +
      p(
        "বাংলাদেশের সর্ববৃহৎ একটি ড্রপশিপিং এবং রিসেলিং প্লাটফর্ম। কোন প্রকার পূঁজি বা ইনভেস্টমেন্ট ছাড়াই ঘরে বসে অসংখ্য ক্যাটেগরির প্রায় দশ হাজারেরও বেশি প্রোডাক্ট নিয়ে বিজনেস করতে পারবেন অনলাইনে আমাদের মাধ্যমে।"
      ) +
      p(
        "২০২৪ সালে Mega Multi Shop যাত্রা শুরু করে একটি সাধারণ লক্ষ্য নিয়ে — বাংলাদেশের প্রতিটি মানুষের কাছে মানসম্পন্ন পণ্য পৌঁছে দেওয়া এবং ঘরে বসে আয়ের সুযোগ তৈরি করা।"
      ),
  },
  {
    path: "/contact",
    title: fullTitle("যোগাযোগ করুন — Contact Us"),
    description:
      "Mega Multi Shop-এর সাথে যোগাযোগ করুন — অর্ডার, ডেলিভারি বা যেকোনো সহায়তার জন্য ফোন, ইমেইল ও WhatsApp-এ আমরা আছি।",
    body:
      h1("যোগাযোগ করুন") +
      p("আমরা সবসময় আপনাকে সাহায্য করতে প্রস্তুত। অর্ডার, ডেলিভারি বা যেকোনো সহায়তার জন্য যোগাযোগ করুন।") +
      p(
        "ফোন: +880 1623-334842 • ইমেইল: support@megamultishop.com • ঠিকানা: সাতক্ষীরা, খুলনা, বাংলাদেশ • সময়: সকাল ১০টা - রাত ১০টা (প্রতিদিন)"
      ),
  },
  {
    path: "/faq",
    title: fullTitle("সাধারণ জিজ্ঞাসা — FAQ"),
    description:
      "অর্ডার, পেমেন্ট, ডেলিভারি ও রিটার্ন নিয়ে ক্রেতাদের সাধারণ প্রশ্নের উত্তর — Mega Multi Shop FAQ।",
    body:
      h1("সাধারণ জিজ্ঞাসা") +
      h2p(
        "কীভাবে অর্ডার করবো?",
        "পছন্দের পণ্যের পেজে গিয়ে সাইজ সিলেক্ট করে 'এখনই কিনুন' বা 'Add to Cart' চাপুন। এরপর Checkout-এ আপনার নাম, মোবাইল নম্বর ও ঠিকানা দিয়ে অর্ডার নিশ্চিত করুন। অ্যাকাউন্ট ছাড়াও (Guest) অর্ডার করা যায়, তবে অ্যাকাউন্ট থাকলে অর্ডার ট্র্যাক করা সহজ হয়।"
      ) +
      h2p(
        "পেমেন্ট কীভাবে করবো?",
        "আমরা ক্যাশ অন ডেলিভারি (পণ্য হাতে পেয়ে টাকা), বিকাশ এবং নগদ — এই তিনটি পদ্ধতি গ্রহণ করি। অগ্রিম পেমেন্ট করতে চাইলে Checkout-এ বিকাশ/নগদ সিলেক্ট করে নির্দেশনা অনুসরণ করুন।"
      ) +
      h2p(
        "ডেলিভারি পেতে কতদিন লাগবে? চার্জ কত?",
        "ঢাকা সিটি ১–৩ কর্মদিবস (চার্জ ৳৭০), সাব ঢাকা (চার্জ ৳১০০), ঢাকার বাইরে ৩–৫ কর্মদিবস (চার্জ ৳১২০)। বিস্তারিত Shipping Policy পেজে দেখুন।"
      ) +
      h2p(
        "অর্ডারের অবস্থা কীভাবে জানবো?",
        "ওয়েবসাইটের Track Order পেজে অর্ডার নম্বর বা মোবাইল নম্বর দিলেই বর্তমান অবস্থা দেখা যাবে। লগইন করা থাকলে My Orders অংশেও সব অর্ডারের অবস্থা দেখা যায়।"
      ) +
      h2p(
        "পণ্য পছন্দ না হলে বা ভুল পণ্য গেলে কী হবে?",
        "ডেলিভারির ৭ দিনের মধ্যে রিটার্ন/এক্সচেঞ্জ করা যায় (পণ্য অব্যবহৃত ও প্যাকেজিংসহ থাকতে হবে)। ভুল বা ক্ষতিগ্রস্ত পণ্য গেলে ডেলিভারি চার্জসহ পুরো টাকা ফেরত দেওয়া হয়। বিস্তারিত Return & Refund Policy পেজে দেখুন।"
      ) +
      h2p(
        "অর্ডার বাতিল করতে পারি কি?",
        "পণ্য কুরিয়ারে পাঠানোর আগ পর্যন্ত বিনা চার্জে বাতিল করা যায়। My Orders থেকে বা Live Chat-এ জানালেই হবে। বিস্তারিত Cancellation Policy পেজে দেখুন।"
      ) +
      h2p(
        "সাইজ নিয়ে দ্বিধা থাকলে কী করবো?",
        "প্রতিটি পণ্যের পেজে সাইজের বিবরণ (যেমন বুকের মাপ, লম্বা) দেওয়া থাকে। তবুও নিশ্চিত না হলে অর্ডারের আগে Live Chat-এ জিজ্ঞেস করুন — আমরা সঠিক সাইজ বেছে নিতে সাহায্য করবো।"
      ) +
      h2p(
        "পণ্যের দামে কি ডেলিভারি চার্জসহ?",
        "না, পণ্যের দামের সাথে ডেলিভারি চার্জ আলাদাভাবে Checkout-এ যোগ হয় এবং মোট হিসাব পরিষ্কারভাবে দেখানো হয় — কোনো লুকানো চার্জ নেই।"
      ) +
      h2p(
        "Reseller হিসেবে কীভাবে যোগ দেবো?",
        "Become a Reseller পেজ থেকে রেজিস্ট্রেশন করলেই নিজের দোকান খুলে আমাদের পণ্য নিজের দামে বিক্রি করে কমিশন আয় করতে পারবেন। আপনার দোকানের আলাদা পেজ ও ড্যাশবোর্ড পাবেন।"
      ) +
      h2p(
        "যোগাযোগ করবো কীভাবে?",
        "ওয়েবসাইটের Live Chat (নিচের ডানদিকের বাটন) সবচেয়ে দ্রুত মাধ্যম। এছাড়া Contact পেজের ফর্ম ব্যবহার করতে পারেন। আমরা সাধারণত কর্মঘণ্টার মধ্যে দ্রুত উত্তর দিই।"
      ),
  },
  {
    path: "/privacy-policy",
    title: fullTitle("প্রাইভেসি পলিসি — Privacy Policy"),
    description:
      "Mega Multi Shop আপনার ব্যক্তিগত তথ্য কীভাবে সংগ্রহ, ব্যবহার ও সুরক্ষা করে — প্রাইভেসি পলিসি পড়ুন।",
    body:
      h1("প্রাইভেসি পলিসি") +
      h2p(
        "১. আমরা কোন তথ্য সংগ্রহ করি",
        "Mega Multi Shop-এ অ্যাকাউন্ট খুলতে বা অর্ডার করতে গেলে আমরা আপনার নাম, মোবাইল নম্বর, ইমেইল ঠিকানা এবং ডেলিভারির ঠিকানা সংগ্রহ করি। Google দিয়ে লগইন করলে আমরা শুধু আপনার নাম, ইমেইল ঠিকানা এবং প্রোফাইল ছবি পাই — আপনার Google পাসওয়ার্ড আমরা কখনোই পাই না বা সংরক্ষণ করি না।"
      ) +
      h2p(
        "২. তথ্য কী কাজে ব্যবহার হয়",
        "আপনার তথ্য শুধুমাত্র অর্ডার প্রসেস করা, পণ্য ডেলিভারি দেওয়া, অর্ডারের আপডেট জানানো, কাস্টমার সাপোর্ট দেওয়া এবং আমাদের সেবার মান উন্নত করার কাজে ব্যবহার হয়। আমরা আপনার ব্যক্তিগত তথ্য কোনো তৃতীয় পক্ষের কাছে বিক্রি করি না।"
      ),
  },
  {
    path: "/terms",
    title: fullTitle("শর্তাবলি — Terms & Conditions"),
    description:
      "Mega Multi Shop ব্যবহারের শর্তাবলি — অর্ডার, পেমেন্ট, ডেলিভারি ও রিটার্ন সংক্রান্ত নিয়মকানুন।",
    body:
      h1("শর্তাবলি") +
      h2p(
        "১. সেবা ব্যবহার",
        "Mega Multi Shop একটি অনলাইন মার্কেটপ্লেস ও রিসেলিং প্ল্যাটফর্ম। এই ওয়েবসাইট ব্যবহার করার মাধ্যমে আপনি এই শর্তাবলিতে সম্মত হচ্ছেন। ভুল বা প্রতারণামূলক তথ্য দিয়ে অ্যাকাউন্ট খোলা বা অর্ডার করা নিষিদ্ধ।"
      ) +
      h2p(
        "২. অর্ডার ও ডেলিভারি",
        "অর্ডার কনফার্ম হওয়ার পর আমাদের টিম ফোনে যাচাই করে ডেলিভারির ব্যবস্থা করে। ডেলিভারি সময় এলাকা ও পণ্যের প্রাপ্যতা অনুযায়ী ২–৫ কর্মদিবস হতে পারে। পণ্য হাতে পেয়ে মূল্য পরিশোধের সুবিধা (ক্যাশ অন ডেলিভারি) প্রযোজ্য ক্ষেত্রে পাওয়া যাবে।"
      ),
  },
  {
    path: "/return-policy",
    title: fullTitle("রিটার্ন ও রিফান্ড পলিসি — Return & Refund Policy"),
    description:
      "Mega Multi Shop-এর রিটার্ন ও রিফান্ড পলিসি — সহজ রিটার্ন ও রিফান্ড প্রক্রিয়া সম্পর্কে জানুন।",
    body:
      h1("রিটার্ন ও রিফান্ড পলিসি") +
      h2p(
        "১. রিটার্নের সময়সীমা",
        "পণ্য ডেলিভারি পাওয়ার ৭ দিনের মধ্যে রিটার্নের অনুরোধ করা যাবে। এই সময়ের পরে পাঠানো অনুরোধ সাধারণত গ্রহণ করা যায় না, তবে বিশেষ ক্ষেত্রে আমাদের সাপোর্ট টিমের সাথে যোগাযোগ করুন।"
      ) +
      h2p(
        "২. কোন পণ্য রিটার্ন করা যাবে",
        "ভুল পণ্য গেলে, পণ্য ক্ষতিগ্রস্ত বা ত্রুটিপূর্ণ হলে, সাইজ/রঙ অর্ডারের সাথে না মিললে, অথবা পণ্যের বিবরণের সাথে বাস্তব পণ্যের বড় ধরনের অমিল থাকলে রিটার্ন বা এক্সচেঞ্জ করা যাবে। পণ্য অবশ্যই অব্যবহৃত, মূল প্যাকেজিংসহ এবং সব ট্যাগ অক্ষত অবস্থায় ফেরত পাঠাতে হবে।"
      ),
  },
  {
    path: "/shipping-policy",
    title: fullTitle("শিপিং ও ডেলিভারি পলিসি — Shipping Policy"),
    description:
      "সারা বাংলাদেশে ডেলিভারি চার্জ ও আনুমানিক সময় — জেলাভিত্তিক চার্জ ও ক্যাশ অন ডেলিভারি সুবিধা।",
    body:
      h1("শিপিং ও ডেলিভারি পলিসি") +
      h2p(
        "১. ডেলিভারি এলাকা",
        "আমরা সারা বাংলাদেশে ডেলিভারি দিয়ে থাকি — ঢাকার ভিতরে এবং ঢাকার বাইরের সব জেলায়। অর্ডারের সময় সঠিক ঠিকানা ও মোবাইল নম্বর দেওয়া নিশ্চিত করুন, ভুল ঠিকানার কারণে ডেলিভারি বিলম্বিত হলে তার দায়িত্ব আমাদের নয়।"
      ) +
      h2p(
        "২. ডেলিভারি চার্জ",
        "রেগুলার চার্জঃ ঢাকা সিটি ৭০ টাকা, সাব ঢাকা ১০০ টাকা এবং ঢাকার বাহিরে ১২০ টাকা। অর্ডারের পরিমাণ বা ওজন অনুযায়ী বিশেষ ক্ষেত্রে চার্জ পরিবর্তিত হতে পারে — সেক্ষেত্রে অর্ডার নিশ্চিত করার আগেই আপনাকে জানিয়ে দেওয়া হবে। চেকআউটের সময় প্রযোজ্য ডেলিভারি চার্জ স্পষ্টভাবে দেখানো হয়।"
      ) +
      h2p(
        "৩. ডেলিভারির সময়",
        "অর্ডার নিশ্চিত হওয়ার পর সাধারণত ২–৫ কর্মদিবসের মধ্যে পণ্য পৌঁছে যায়। ঢাকার ভিতরে সাধারণত দ্রুত (১–৩ কর্মদিবস) এবং ঢাকার বাইরে ৩–৫ কর্মদিবস লাগতে পারে। প্রাকৃতিক দুর্যোগ, হরতাল বা কুরিয়ার জটিলতায় সময় বেশি লাগলে আমরা আপনাকে জানিয়ে দেবো।"
      ),
  },
  {
    path: "/cancellation-policy",
    title: fullTitle("অর্ডার বাতিল পলিসি — Cancellation Policy"),
    description:
      "Mega Multi Shop-এ অর্ডার বাতিলের নিয়ম ও প্রক্রিয়া — কখন ও কীভাবে অর্ডার বাতিল করা যায়।",
    body:
      h1("অর্ডার বাতিল পলিসি") +
      h2p(
        "১. কখন অর্ডার বাতিল করা যাবে",
        "পণ্য কুরিয়ারে পাঠানোর (dispatch) আগ পর্যন্ত যেকোনো সময় অর্ডার বাতিল করা যাবে — কোনো চার্জ ছাড়াই। পণ্য পাঠিয়ে দেওয়ার পর বাতিল করা যায় না, তবে ডেলিভারির পর রিটার্ন পলিসি অনুযায়ী ফেরত দেওয়া যাবে।"
      ) +
      h2p(
        "২. কীভাবে বাতিল করবেন",
        "আপনার অ্যাকাউন্টের My Orders থেকে অর্ডারটি বাতিলের অনুরোধ করুন, অথবা Live Chat / Contact পেজে অর্ডার নম্বর জানিয়ে বাতিলের কথা বলুন। অনুরোধ পাওয়ার পর আমাদের টিম বাতিল নিশ্চিত করে জানিয়ে দেবে।"
      ),
  },
  {
    path: "/disclaimer",
    title: fullTitle("দায়স্বীকার — Disclaimer"),
    description: "Mega Multi Shop ওয়েবসাইটের তথ্য ও প্রোডাক্ট সম্পর্কিত দায়স্বীকার বিবৃতি।",
    body:
      h1("দায়স্বীকার") +
      h2p(
        "১. পণ্যের ছবি ও বিবরণ",
        "পণ্যের ছবি যথাসম্ভব বাস্তবের কাছাকাছি রাখা হয়, তবে স্ক্রিনের সেটিংসের কারণে রঙে সামান্য পার্থক্য থাকতে পারে। বিবরণে কোনো ভুল নজরে এলে আমাদের জানান — আমরা দ্রুত সংশোধন করবো।"
      ) +
      h2p(
        "২. দাম পরিবর্তন",
        "পণ্যের দাম ও অফার যেকোনো সময় পরিবর্তিত হতে পারে। আপনার অর্ডার নিশ্চিত হওয়ার মুহূর্তের দামই চূড়ান্ত — পরে দাম বদলালেও নিশ্চিত অর্ডারে তা প্রভাব ফেলবে না। স্পষ্ট মূল্য-ভুলের ক্ষেত্রে আমরা অর্ডার বাতিল করে পুরো টাকা ফেরত দেওয়ার অধিকার রাখি।"
      ),
  },
  {
    path: "/gift-cards",
    title: fullTitle("Gift Cards — গিফট কার্ড"),
    description: "Mega Multi Shop গিফট কার্ড কিনুন প্রিয়জনের জন্য।",
    body:
      h1("গিফট কার্ড") +
      p(
        "প্রিয়জনের জন্য গিফট কার্ড কিনুন — কার্ডের কোডটি চেকআউটে ব্যবহার করলেই অর্ডারের মূল্য থেকে সেই পরিমাণ কমে যাবে। কেনার ধাপ: নিচে পরিমাণ বেছে bKash/Nagad/ব্যাংকে টাকা পাঠিয়ে TrxID দিন। আমরা পেমেন্ট যাচাই করার পর কার্ডটি চালু করব — তার আগে কার্ডে কোনো ব্যালেন্স থাকবে না।"
      ),
  },
];

function attr(html, re, value) {
  return html.replace(re, (m, pre, post) => `${pre}${esc(value)}${post}`);
}

function buildShell(template, route) {
  const canonical = route.path === "/" ? `${SITE_URL}/` : `${SITE_URL}${route.path}`;
  const description = desc160(route.description);
  let html = template;
  html = html.replace(/<title>.*?<\/title>/, () => `<title>${esc(route.title)}</title>`);
  html = attr(html, /(<meta name="description" content=")[^"]*(")/, description);
  html = attr(html, /(<link rel="canonical" href=")[^"]*(")/, canonical);
  html = attr(html, /(<meta property="og:url" content=")[^"]*(")/, canonical);
  html = attr(html, /(<meta property="og:title" content=")[^"]*(")/, route.title);
  html = attr(html, /(<meta property="og:description" content=")[^"]*(")/, description);
  html = attr(html, /(<meta name="twitter:title" content=")[^"]*(")/, route.title);
  html = attr(html, /(<meta name="twitter:description" content=")[^"]*(")/, description);
  const block = `<main data-prerender-shell>${route.body}</main>`;
  html = html.replace('<div id="root"></div>', () => `<div id="root">${block}</div>`);
  if (!html.includes("data-prerender-shell")) {
    throw new Error(`root injection failed for ${route.path}`);
  }
  return html;
}

function main() {
  const template = readFileSync(join(DIST, "index.html"), "utf8");
  for (const route of ROUTES) {
    const html = buildShell(template, route);
    const out =
      route.path === "/"
        ? join(DIST, "index.html")
        : join(DIST, route.path.slice(1), "index.html");
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, html, "utf8");
    console.log(`[prerender] ${route.path} -> ${out.replace(`${DIST}/`, "dist/")}`);
  }
  console.log(`[prerender] wrote ${ROUTES.length} shells`);

  // Update check marker: the running app polls /version.json (SW bypasses
  // it) and shows a refresh banner when the deployed main asset changes,
  // so long-open tabs never sit on an old build.
  const assetMatch = template.match(/\/assets\/(index-[A-Za-z0-9_-]+\.js)/);
  if (assetMatch) {
    writeFileSync(
      join(DIST, "version.json"),
      JSON.stringify({ asset: assetMatch[1] }),
      "utf8"
    );
    console.log(`[prerender] version.json -> ${assetMatch[1]}`);
  }
}

main();
