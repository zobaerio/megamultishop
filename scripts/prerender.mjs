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
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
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
    title: "MegaMultiShop — ৯,৩০০+ প্রোডাক্ট, সারা বাংলাদেশে ক্যাশ অন ডেলিভারি",
    description:
      "ফ্যাশন, গ্যাজেট, হোম অ্যান্ড ডেকোরসহ ৯,৩০০+ প্রোডাক্ট এক ঠিকানায়। সারা বাংলাদেশে ক্যাশ অন ডেলিভারি, ৭ দিনের রিটার্ন। হটলাইন: 01623-334842",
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
      "ফ্যাশন, গ্যাজেট, হোম অ্যান্ড ডেকোরসহ ৯,৩০০+ প্রোডাক্ট এক ঠিকানায়। সারা বাংলাদেশে ক্যাশ অন ডেলিভারি, ৭ দিনের রিটার্ন। হটলাইন: 01623-334842",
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
    title: "MegaMultiShop — ৯,৩০০+ প্রোডাক্ট, সারা বাংলাদেশে ক্যাশ অন ডেলিভারি",
    description:
      "Mega Multi Shop-এর রিসেলার হিসেবে যোগ দিন — নিজের দাম বসিয়ে বিক্রি করে লাভ করুন, লিংক শেয়ারে ৫% কমিশন। আবেদন জমা দিন, অ্যাডমিন রিভিউ করে অনুমোদন দিলেই ড্যাশবোর্ড চালু হবে।",
    body:
      h1("রিসেলার হিসেবে যোগ দিন") +
      p(
        "নিজের দাম বসিয়ে বিক্রি করলে শপের দামের উপরের অংশ পুরোটাই আপনার লাভ, আর লিংক শেয়ারে ৫% কমিশন। আবেদন জমা দিন — অ্যাডমিন রিভিউ করে অনুমোদন দিলেই ড্যাশবোর্ড চালু হবে।"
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
    path: "/reseller-program",
    title: fullTitle("রিসেলার প্রোগ্রাম — ঘরে বসে আয় করুন"),
    description: "MegaMultiShop রিসেলার: নিজের দাম বসিয়ে লাভ, লিংক শেয়ারে ৫% কমিশন, ৯,৩০০+ প্রোডাক্ট, ক্যাশ অন ডেলিভারি। কিভাবে অর্ডার ও কমিশন পাবেন ধাপে ধাপে গাইড ও ভিডিও।",
    body: h1("রিসেলার প্রোগ্রাম — ঘরে বসে আয় করুন") +
      h2p("রিসেলার হিসেবে কিভাবে আয় করবো?", "প্রোডাক্টের পাশের + বাটনে ক্লিক করে নিজের শপে যোগ করুন, নিজের দাম বসান, লিংক শেয়ার করুন। শপের দামের উপরে যা থাকবে পুরোটাই আপনার লাভ। লিংক শেয়ার করে কেউ কিনলে ৫% কমিশন (ডেলিভারি চার্জ বাদে)।") +
      h2p("টিম বানিয়ে কমিশন কিভাবে পাবো?", "রেফারেল লিংক দিয়ে জয়েন করলেও টিমে আসবে, রেজিস্ট্রেশনের সময় সেলার কোড বসালেও টিমে আসবে — যোগ দেওয়া সম্পূর্ণ ফ্রি। টিম মেম্বারের অর্ডার ডেলিভারি হলে ৪ জেনারেশন পর্যন্ত কমিশন: লেভেল ১-এ ১.৫%, লেভেল ২-এ ১%, লেভেল ৩-এ ০.৫%, লেভেল ৪-এ ০.৫% (ডেলিভারি চার্জ বাদে)। উদাহরণ: ৳১,০০০ অর্ডারে ৳১৫/৳১০/৳৫/৳৫। বাতিল/রিটার্ন হলে কমিশন ফেরত সমন্বয় হয়।") +
      h2p("কমিশন কিভাবে তুলবো?", "লাভ ও কমিশন ওয়ালেটে জমা হয়। ৳৫০০ বা তার বেশি হলে বিকাশ, নগদ, রকেট বা ব্যাংকে উইথড্র করা যায়।") +
      h2p("নতুন রিসেলারের প্রথম অর্ডারে কি অগ্রিম লাগে?", "প্রথম দুই অর্ডারে ডেলিভারি চার্জ অগ্রিম দিতে হয়। দুইটা ডেলিভারি সম্পন্ন হলে আর অগ্রিম লাগে না।"),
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

async function main() {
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

  try {
    await catalogueShells(template);
  } catch (e) {
    console.warn(`[prerender] WARNING catalogue shells skipped: ${e.message}`);
  }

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

main().catch((e) => { console.error(e); process.exit(1); });

/* ------------------------------------------------------------------ */
/* Catalogue shells: every product + category page (2026-12-17).      */
/*                                                                    */
/* Search Console flagged "Alternate page with proper canonical":    */
/* product pages served the homepage shell (canonical = /) until JS  */
/* ran, so Google could treat 9,300+ products as homepage dupes.     */
/* Now each /product/<slug> and /category/<slug> gets a static shell */
/* with its own title/description/canonical/OG/JSON-LD + visible     */
/* real content, generated from live catalogue data at build time.   */
/* Shells use a slim head (same boot assets) to keep 9.4k files      */
/* small. Fail-soft like the sitemap: a fetch error logs loudly and  */
/* leaves the static shells in place rather than failing the deploy. */
/* ------------------------------------------------------------------ */

const VALID_SLUG = /^[a-z0-9][a-z0-9-]*$/i;
const escAttr = (s) => esc(s).replace(/"/g, "&quot;");
const bn = (n) => Number(n).toLocaleString("bn-BD");

function readEnv() {
  const env = { ...process.env };
  const envFile = join(ROOT, ".env.production");
  if (existsSync(envFile)) {
    for (const line of readFileSync(envFile, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  return env;
}

async function fetchProducts(baseUrl, anonKey) {
  const headers = { apikey: anonKey, Authorization: `Bearer ${anonKey}` };
  const selects = [
    "id,slug,name,price,discount_price,images,category,description,stock,brand",
    "id,slug,name,price,discount_price,images,category,stock",
  ];
  for (const select of selects) {
    const rows = [];
    let ok = true;
    for (let offset = 0; ; offset += 1000) {
      const url =
        `${baseUrl}/rest/v1/products?select=${encodeURIComponent(select)}` +
        `&order=slug.asc&limit=1000&offset=${offset}`;
      const res = await fetch(url, { headers });
      if (!res.ok) { ok = false; break; }
      const page = await res.json();
      rows.push(...page);
      if (page.length < 1000) break;
    }
    if (ok && rows.length) return rows;
  }
  throw new Error("products fetch failed");
}

/** Parse the static category tree (src/data/categories.ts). */
function parseCategoryTree() {
  const src = readFileSync(join(ROOT, "src/data/categories.ts"), "utf8");
  const groups = [];
  const groupRe = /^ {4}name: "([^"]+)",\n {4}slug: "([^"]+)"/gm;
  let m;
  while ((m = groupRe.exec(src))) {
    groups.push({ name: m[1], slug: m[2], subs: [], at: m.index });
  }
  const subRe = /\{ id: "[^"]+", name: "([^"]+)", slug: "([^"]+)"/g;
  while ((m = subRe.exec(src))) {
    let owner = null;
    for (const g of groups) if (g.at < m.index) owner = g;
    if (owner) owner.subs.push({ name: m[1], slug: m[2] });
  }
  return groups;
}

/** Slim boot head extracted from the built template (same assets). */
function slimParts(template) {
  const grab = (re) => (template.match(re) || [""])[0];
  const grabAll = (re) => (template.match(re) || []).join("");
  return {
    verification: grab(/<meta name="google-site-verification"[^>]*>/),
    fonts:
      grab(/<link rel="preload" as="style" href="https:\/\/fonts\.googleapis\.com[^>]*>/) +
      grab(/<noscript><link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*><\/noscript>/),
    splashStyle: grab(/<style>[\s\S]*?<\/style>/),
    assets:
      grab(/<script type="module"[^>]*><\/script>/) +
      grabAll(/<link rel="modulepreload"[^>]*>/g) +
      grab(/<link rel="stylesheet" crossorigin href="\/assets\/[^"]*">/),
    splash: grab(/<div id="app-splash"[\s\S]*?<\/div>\s*(?=<div id="root">)/),
  };
}

function catalogueShell(parts, { title, description, canonical, image, type, jsonLd, body, keywords }) {
  const desc = desc160(description);
  const ogImage = image || "https://qjcixsiuhxtagrccwjkg.supabase.co/storage/v1/object/public/site-assets/og/og-image-v2.jpg";
  const ld = jsonLd
    .map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`)
    .join("");
  return `<!doctype html><html lang="bn"><head><meta charset="UTF-8" />${parts.verification}` +
    `<meta name="viewport" content="width=device-width, initial-scale=1.0" />` +
    `<title>${esc(title)}</title><meta name="description" content="${escAttr(desc)}" />` +
    (keywords ? `<meta name="keywords" content="${escAttr(keywords)}" />` : "") +
    `<link rel="alternate" hreflang="bn-BD" href="${escAttr(canonical)}" /><link rel="alternate" hreflang="x-default" href="${escAttr(canonical)}" />` +
    `<link rel="canonical" href="${escAttr(canonical)}" />` +
    `<link rel="manifest" href="/manifest.webmanifest" />` +
    `<link rel="preconnect" href="https://qjcixsiuhxtagrccwjkg.supabase.co" crossorigin />` +
    `<link rel="preconnect" href="https://shopbasebd.com" />` +
    `<link rel="preconnect" href="https://images.weserv.nl" />` +
    parts.fonts + parts.splashStyle +
    `<meta name="theme-color" content="#ff5722" />` +
    `<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" />` +
    `<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />` +
    `<meta property="og:type" content="${type}" /><meta property="og:locale" content="bn_BD" />` +
    `<meta property="og:site_name" content="${SITE_NAME}" />` +
    `<meta property="og:url" content="${escAttr(canonical)}" />` +
    `<meta property="og:title" content="${escAttr(title)}" />` +
    `<meta property="og:description" content="${escAttr(desc)}" />` +
    `<meta property="og:image" content="${escAttr(ogImage)}" />` +
    `<meta name="twitter:card" content="summary_large_image" />` +
    `<meta name="twitter:title" content="${escAttr(title)}" />` +
    `<meta name="twitter:description" content="${escAttr(desc)}" />` +
    `<meta name="twitter:image" content="${escAttr(ogImage)}" />` +
    ld + parts.assets +
    `</head><body>${parts.splash}<div id="root"><main data-prerender-shell>${body}</main></div></body></html>`;
}

const DELIVERY_LINE =
  "সারা বাংলাদেশে ক্যাশ অন ডেলিভারি — ডেলিভারি চার্জ ঢাকা সিটি ৳৭০, সাব ঢাকা ৳১০০, ঢাকার বাইরে ৳১২০; ডেলিভারি ২–৫ কর্মদিবস, রিটার্ন ৭ দিনের মধ্যে। Hotline: 01623-334842।";


/** Benefit copy mirror: parse src/lib/productBenefits.ts RULES (single source). */
function loadBenefits() {
  try {
    const src = readFileSync(join(ROOT, "src/lib/productBenefits.ts"), "utf8");
    const rules = [];
    const re = /keys: \[([^\]]+)\], hook: "([^"]+)",\s*benefits: \[([^\]]+)\],\s*solves: "([^"]+)",\s*whyBuy: "([^"]+)"/g;
    let m;
    while ((m = re.exec(src))) {
      rules.push({ keys: [...m[1].matchAll(/"([^"]+)"/g)].map(x=>x[1].toLowerCase()),
        hook: m[2], benefits: [...m[3].matchAll(/"([^"]+)"/g)].map(x=>x[1]), solves: m[4], whyBuy: m[5] });
    }
    const fb = src.match(/const FALLBACK[^}]*hook: "([^"]+)",\s*benefits: \[([^\]]+)\],\s*solves: "([^"]+)",\s*whyBuy: "([^"]+)"/);
    const fallback = fb ? { hook: fb[1], benefits: [...fb[2].matchAll(/"([^"]+)"/g)].map(x=>x[1]), solves: fb[3], whyBuy: fb[4] } : rules[0];
    return (prod) => {
      const hay = `${prod.category||""} ${prod.name||""} ${prod.description||""}`.toLowerCase();
      return rules.find(r => r.keys.some(k => hay.includes(k))) || fallback;
    };
  } catch { return () => ({hook:"",benefits:[],solves:"",whyBuy:""}); }
}
const shippingSchema = { "@type":"OfferShippingDetails", shippingRate:{ "@type":"MonetaryAmount", value:70, currency:"BDT" },
  shippingDestination:{ "@type":"DefinedRegion", addressCountry:"BD" },
  deliveryTime:{ "@type":"ShippingDeliveryTime", handlingTime:{ "@type":"QuantitativeValue", minValue:0, maxValue:1, unitCode:"DAY" },
    transitTime:{ "@type":"QuantitativeValue", minValue:1, maxValue:5, unitCode:"DAY" } } };
const returnSchema = { "@type":"MerchantReturnPolicy", applicableCountry:"BD", returnPolicyCategory:"https://schema.org/MerchantReturnFiniteReturnWindow",
  merchantReturnDays:7, returnMethod:"https://schema.org/ReturnByMail", returnFees:"https://schema.org/ReturnShippingFees" };

async function catalogueShells(template) {
  const env = readEnv();
  const baseUrl = env.VITE_SUPABASE_URL;
  const anonKey = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!baseUrl || !anonKey) throw new Error("Supabase env missing");
  const products = await fetchProducts(baseUrl, anonKey);
  const groups = parseCategoryTree();
  const benefitsOf = loadBenefits();
  const parts = slimParts(template);
  if (!parts.assets.includes("/assets/index-")) throw new Error("boot assets not found in template");

  const trailOf = new Map(); // slug -> [{name,slug}...]
  for (const g of groups) {
    trailOf.set(g.slug, [{ name: g.name, slug: g.slug }]);
    for (const s of g.subs) {
      trailOf.set(s.slug, [{ name: g.name, slug: g.slug }, { name: s.name, slug: s.slug }]);
    }
  }
  const crumbs = (trail, leaf) => ({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      ...trail.map((c, i) => ({
        "@type": "ListItem", position: i + 2, name: c.name,
        item: `${SITE_URL}/category/${c.slug}`,
      })),
      ...(leaf ? [{ "@type": "ListItem", position: trail.length + 2, name: leaf.name, item: leaf.url }] : []),
    ],
  });

  const byCategory = new Map();
  for (const prod of products) {
    if (!prod.slug || !VALID_SLUG.test(prod.slug) || !prod.name) continue;
    if (!byCategory.has(prod.category)) byCategory.set(prod.category, []);
    if (!byCategory.get(prod.category).some(x=>x.slug===prod.slug)) byCategory.get(prod.category).push(prod);
  }
  const seen = new Set();
  let productShells = 0, skipped = 0;
  for (const prod of products) {
    if (!prod.slug || !VALID_SLUG.test(prod.slug) || seen.has(prod.slug) || !prod.name) {
      skipped++;
      continue;
    }
    seen.add(prod.slug);

    const sell = prod.discount_price || prod.price;
    const canonical = `${SITE_URL}/product/${prod.slug}`;
    const trail = trailOf.get(prod.category) || [];
    const catName = trail.length ? trail[trail.length - 1].name : String(prod.category || "").replace(/-/g, " ");
    const ben = benefitsOf(prod);
    const description = `${prod.name} মাত্র ৳${bn(sell)} — ${ben.hook} ${ben.solves} সারা বাংলাদেশে ক্যাশ অন ডেলিভারি, ৭ দিনের রিটার্ন।`;
    const images = (prod.images || []).filter(Boolean);
    const jsonLd = [{
      "@context": "https://schema.org",
      "@type": "Product",
      name: prod.name,
      description: desc160(description),
      keywords: `${prod.name}, ${catName}, online shopping Bangladesh, ক্যাশ অন ডেলিভারি`,
      image: images.slice(0, 3),
      sku: String(prod.id || "").slice(0, 8).toUpperCase(),
      category: catName,
      ...(prod.brand?.trim() ? { brand: { "@type": "Brand", name: prod.brand.trim() } } : {}),
      offers: {
        "@type": "Offer",
        url: canonical,
        priceCurrency: "BDT",
        price: sell,
        availability: prod.stock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
        shippingDetails: shippingSchema,
        hasMerchantReturnPolicy: returnSchema,
      },
    }, crumbs(trail, { name: prod.name, url: canonical }),
    { "@context":"https://schema.org", "@type":"FAQPage", mainEntity:[
      { "@type":"Question", name:`${prod.name} এর দাম কত?`, acceptedAnswer:{ "@type":"Answer", text:`MegaMultiShop-এ ${prod.name} এর দাম ৳${bn(sell)}। ডেলিভারি চার্জ ঢাকা সিটি ৳৭০, সাব ঢাকা ৳১০০, ঢাকার বাইরে ৳১২০।` } },
      { "@type":"Question", name:`${prod.name} কিভাবে অর্ডার করবো?`, acceptedAnswer:{ "@type":"Answer", text:"প্রোডাক্ট পেজে সাইজ সিলেক্ট করে এখনই কিনুন চাপুন, নাম-মোবাইল-ঠিকানা দিয়ে অর্ডার নিশ্চিত করুন। ক্যাশ অন ডেলিভারি — পণ্য হাতে পেয়ে টাকা দিন।" } },
      { "@type":"Question", name:"রিটার্ন করা যাবে কি?", acceptedAnswer:{ "@type":"Answer", text:"ডেলিভারির ৭ দিনের মধ্যে অব্যবহৃত পণ্য প্যাকেজিংসহ রিটার্ন করা যায়। ভুল বা ক্ষতিগ্রস্ত পণ্যে ডেলিভারি চার্জসহ পুরো টাকা ফেরত।" } },
    ]}];
    const priceHtml = prod.discount_price && prod.price > prod.discount_price
      ? `<p>দাম: <strong>৳${bn(sell)}</strong> <s>৳${bn(prod.price)}</s></p>`
      : `<p>দাম: <strong>৳${bn(sell)}</strong></p>`;
    const body =
      h1(prod.name) +
      (images[0] ? `<p><img src="${escAttr(images[0])}" alt="${escAttr(prod.name + " — " + catName + " online Bangladesh")}" width="600" loading="eager" fetchpriority="high" /></p>` : "") +
      priceHtml +
      (trail.length
        ? `<p>ক্যাটাগরি: ${trail.map((c) => `<a href="/category/${c.slug}">${esc(c.name)}</a>`).join(" › ")}</p>`
        : "") +
      (ben.hook ? `<h2>${esc(ben.hook)}</h2>` : "") +
      (ben.benefits.length ? `<h2>গুণাবলী</h2><ul>${ben.benefits.map(b=>`<li>${esc(b)}</li>`).join("")}</ul>` : "") +
      (ben.solves ? h2p("কোন সমস্যা মেটায়", ben.solves) : "") +
      (ben.whyBuy ? h2p("কেন কিনবেন", ben.whyBuy) : "") +
      (prod.description?.trim() ? p(prod.description.trim().slice(0, 600)) : "") +
      h2p(`${prod.name} এর দাম কত?`, `দাম ৳${bn(sell)}। ${DELIVERY_LINE}`) +
      (()=>{ const rel=(byCategory.get(prod.category)||[]).filter(x=>x.slug!==prod.slug).slice(0,8);
        return rel.length?`<h2>একই ক্যাটাগরির আরও প্রোডাক্ট</h2><ul>${rel.map(x=>`<li><a href="/product/${x.slug}">${esc(x.name)}</a> — ৳${bn(x.discount_price||x.price)}</li>`).join("")}</ul>`:""; })() +
      p(DELIVERY_LINE) +
      `<p><a href="/products">সব প্রোডাক্ট দেখুন</a> · <a href="/categories">সব ক্যাটাগরি</a></p>`;
    const html = catalogueShell(parts, {
      title: fullTitle(`${prod.name} — ৳${bn(sell)} | ক্যাশ অন ডেলিভারি`), description, canonical,
      image: images[0], type: "product", jsonLd, body,
      keywords: `${prod.name}, ${catName}, buy online Bangladesh, অনলাইনে কিনুন, ক্যাশ অন ডেলিভারি, MegaMultiShop`,
    });
    const out = join(DIST, "product", prod.slug, "index.html");
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, html, "utf8");
    productShells++;
  }

  let categoryShells = 0;
  const allCats = [];
  for (const g of groups) {
    allCats.push({ ...g, trail: [{ name: g.name, slug: g.slug }],
      memberSlugs: [g.slug, ...g.subs.map((s) => s.slug)] });
    for (const s of g.subs) {
      allCats.push({ ...s, trail: [{ name: g.name, slug: g.slug }, { name: s.name, slug: s.slug }],
        memberSlugs: [s.slug] });
    }
  }
  for (const cat of allCats) {
    const items = cat.memberSlugs.flatMap((slug) => byCategory.get(slug) || []);
    const canonical = `${SITE_URL}/category/${cat.slug}`;
    const prices = items.map(i=>i.discount_price||i.price).filter(Boolean);
    const priceRange = prices.length ? `দাম ৳${bn(Math.min(...prices))} থেকে ৳${bn(Math.max(...prices))}` : "";
    const title = fullTitle(`${cat.name} অনলাইনে কিনুন — ক্যাশ অন ডেলিভারি`);
    const description =
      `${cat.name} — MegaMultiShop-এ ${bn(items.length)}টি প্রোডাক্ট, ${priceRange}। সারা বাংলাদেশে ক্যাশ অন ডেলিভারি (ঢাকা ৳৭০/সাব ঢাকা ৳১০০/বাইরে ৳১২০), ৭ দিনের রিটার্ন।`;
    const image = items.find((i) => i.images?.[0])?.images[0];
    const links = items.slice(0, 24)
      .map((i) => `<li><a href="/product/${i.slug}">${esc(i.name)}</a> — ৳${bn(i.discount_price || i.price)}</li>`)
      .join("");
    const body =
      h1(`${cat.name} — অনলাইনে কিনুন`) +
      p(`Mega Multi Shop-এ ${cat.name} ক্যাটাগরিতে ${bn(items.length)}টি প্রোডাক্ট রয়েছে। ${priceRange}। পছন্দের প্রোডাক্টে ক্লিক করে সাইজ বেছে অর্ডার করুন — টাকা পণ্য হাতে পেয়ে (ক্যাশ অন ডেলিভারি)।`) +
      h2p(`${cat.name} কোথায় কিনবো?`, `MegaMultiShop-এ ঘরে বসে অর্ডার করুন। ডেলিভারি চার্জ ঢাকা সিটি ৳৭০, সাব ঢাকা ৳১০০, ঢাকার বাইরে ৳১২০; ডেলিভারি ২–৫ কর্মদিবস, রিটার্ন ৭ দিনের মধ্যে। হটলাইন 01623-334842।`) +
      (links ? `<h2>জনপ্রিয় প্রোডাক্ট</h2><ul>${links}</ul>` : "") +
      p(DELIVERY_LINE) +
      `<p><a href="/categories">সব ক্যাটাগরি</a> · <a href="/products">সব প্রোডাক্ট</a></p>`;
    const html = catalogueShell(parts, {
      title, description, canonical, image, type: "website",
      jsonLd: [crumbs(cat.trail.slice(0, -1), { name: cat.name, url: canonical }),
        { "@context":"https://schema.org", "@type":"CollectionPage", name:cat.name, url:canonical, description:desc160(description),
          mainEntity:{ "@type":"ItemList", numberOfItems:items.length,
            itemListElement: items.slice(0,24).map((i,idx)=>({ "@type":"ListItem", position:idx+1, url:`${SITE_URL}/product/${i.slug}`, name:i.name })) } },
        { "@context":"https://schema.org", "@type":"FAQPage", mainEntity:[
          { "@type":"Question", name:`${cat.name} এর দাম কত থেকে শুরু?`, acceptedAnswer:{ "@type":"Answer", text:`MegaMultiShop-এ ${cat.name} ${priceRange}। ক্যাশ অন ডেলিভারি সারা বাংলাদেশে।` } },
          { "@type":"Question", name:"ডেলিভারি চার্জ কত?", acceptedAnswer:{ "@type":"Answer", text:"ঢাকা সিটি ৳৭০, সাব ঢাকা ৳১০০, ঢাকার বাইরে ৳১২০। ডেলিভারি ২–৫ কর্মদিবস।" } },
        ]}], body,
      keywords: `${cat.name}, buy online Bangladesh, অনলাইনে কিনুন, ক্যাশ অন ডেলিভারি, MegaMultiShop`,
    });
    const out = join(DIST, "category", cat.slug, "index.html");
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, html, "utf8");
    categoryShells++;
  }
  console.log(
    `[prerender] catalogue shells: ${productShells} products, ${categoryShells} categories ` +
    `(${groups.length} groups), skipped ${skipped} invalid/duplicate slugs`
  );
}
