import { Category } from "@/types";

// Category structure mirrored from the owner's ShopBase BD catalog
// (shopbasebd.com/store/products/all, extracted 2026-12-07).
// Sub-category ids are "sb-<ShopBase category ID>" so products imported
// later can be traced back to their ShopBase category. productCount is
// the count shown on ShopBase at extraction time.

export const categories: Category[] = [
  {
    id: "1",
    name: "জেন্টস উইন্টার",
    slug: "gents-winter",
    icon: "🧥",
    productCount: 1304,
    subcategories: [
      { id: "sb-45", name: "সলিড হুডি", slug: "solid-hoodie", productCount: 437 },
      { id: "sb-111", name: "কনট্রাস্ট হুডি", slug: "contrast-hoodie", productCount: 146 },
      { id: "sb-47", name: "প্যাডিং জ্যাকেট", slug: "padding-jacket-gents", productCount: 66 },
      { id: "sb-113", name: "ভার্সিটি জ্যাকেট", slug: "varsity-jacket-gents", productCount: 24 },
      { id: "sb-115", name: "ভেস্ট জ্যাকেট", slug: "vest-jacket", productCount: 7 },
      { id: "sb-118", name: "জেন্টস সুইটশার্ট", slug: "gents-sweatshirt", productCount: 150 },
      { id: "sb-56", name: "জেন্টস সুয়েটার", slug: "gents-sweater", productCount: 21 },
      { id: "sb-34", name: "ফুল স্লীভ টিশার্ট", slug: "full-sleeve-tshirt-gents", productCount: 66 },
      { id: "sb-117", name: "ডেনিম শার্ট", slug: "denim-shirt", productCount: 12 },
      { id: "sb-112", name: "ডেনিম জ্যাকেট", slug: "denim-jacket-gents", productCount: 4 },
      { id: "sb-114", name: "জেন্টস শ্যাকেট", slug: "gents-shacket", productCount: 22 },
      { id: "sb-48", name: "হুডি সেট", slug: "hoodie-set-gents", productCount: 32 },
      { id: "sb-31", name: "ফুল স্লিভ সেট", slug: "full-sleeve-set", productCount: 221 },
      { id: "sb-119", name: "ডেনিম প্যান্ট", slug: "denim-pant", productCount: 5 },
      { id: "sb-120", name: "জগারস", slug: "joggers-gents", productCount: 0 },
      { id: "sb-49", name: "প্যান্ট+ট্রাউজার", slug: "pant-trouser", productCount: 23 },
    ]
  },
  {
    id: "2",
    name: "লেডিস উইন্টার",
    slug: "ladies-winter",
    icon: "🧣",
    productCount: 204,
    subcategories: [
      { id: "sb-44", name: "লেডিস হুডি", slug: "ladies-hoodie", productCount: 122 },
      { id: "sb-103", name: "ভার্সিটি জ্যাকেট", slug: "varsity-jacket-ladies", productCount: 8 },
      { id: "sb-104", name: "লেডিস জ্যাকেট", slug: "ladies-jacket", productCount: 7 },
      { id: "sb-46", name: "ডেনিম জ্যাকেট", slug: "denim-jacket-ladies", productCount: 14 },
      { id: "sb-76", name: "লেডিস ওভারকোট", slug: "ladies-overcoat", productCount: 7 },
      { id: "sb-106", name: "লেডিস সুয়েটার", slug: "ladies-sweater", productCount: 6 },
      { id: "sb-107", name: "সুয়েটশার্ট", slug: "sweatshirt-ladies", productCount: 45 },
      { id: "sb-108", name: "লেডিস শাল", slug: "ladies-shawl", productCount: 0 },
    ]
  },
  {
    id: "3",
    name: "কিডস উইন্টার",
    slug: "kids-winter",
    icon: "🧒",
    productCount: 519,
    subcategories: [
      { id: "sb-109", name: "প্যাডিং জ্যাকেট", slug: "padding-jacket-kids", productCount: 12 },
      { id: "sb-121", name: "গার্লস হুডি", slug: "girls-hoodie", productCount: 0 },
      { id: "sb-101", name: "হুডি সেট", slug: "hoodie-set-kids", productCount: 32 },
      { id: "sb-116", name: "হুডি সেট-২", slug: "hoodie-set-2", productCount: 227 },
      { id: "sb-122", name: "হুডি সেট-৩", slug: "hoodie-set-3", productCount: 169 },
      { id: "sb-124", name: "হুডি সেট-৪", slug: "hoodie-set-4", productCount: 30 },
      { id: "sb-102", name: "সুইটশার্ট সেট", slug: "sweatshirt-set-kids", productCount: 37 },
      { id: "sb-110", name: "ব্লাঙ্কেট", slug: "blanket", productCount: 7 },
      { id: "sb-123", name: "গার্লস ওভারকোট", slug: "girls-overcoat", productCount: 5 },
    ]
  },
  {
    id: "4",
    name: "ছেলেদের পোশাক",
    slug: "mens-clothing",
    icon: "👕",
    productCount: 2646,
    subcategories: [
      { id: "sb-19", name: "পলো শার্ট", slug: "polo-shirt", productCount: 568 },
      { id: "sb-99", name: "কাতুয়া", slug: "katua", productCount: 57 },
      { id: "sb-3", name: "ড্রপসোল্ডার টিশার্ট", slug: "drop-shoulder-tshirt", productCount: 812 },
      { id: "sb-80", name: "বেসিক টিশার্ট", slug: "basic-tshirt", productCount: 85 },
      { id: "sb-33", name: "প্রিন্ট শার্ট", slug: "print-shirt", productCount: 243 },
      { id: "sb-81", name: "সলিড শার্ট", slug: "solid-shirt", productCount: 145 },
      { id: "sb-82", name: "চেক শার্ট", slug: "check-shirt", productCount: 50 },
      { id: "sb-59", name: "শার্ট কম্বো", slug: "shirt-combo", productCount: 53 },
      { id: "sb-32", name: "শর্ট কম্বো", slug: "short-combo", productCount: 246 },
      { id: "sb-75", name: "হাফ স্লিভ সেট", slug: "half-sleeve-set", productCount: 252 },
      { id: "sb-1", name: "এমব্রো. পাঞ্জাবি", slug: "embro-panjabi", productCount: 16 },
      { id: "sb-63", name: "প্রিন্ট পাঞ্জাবি", slug: "print-panjabi", productCount: 71 },
      { id: "sb-2", name: "পাঞ্জাবি কম্বো", slug: "panjabi-combo", productCount: 8 },
      { id: "sb-93", name: "ওয়ার্ল্ড কাপ", slug: "world-cup", productCount: 40 },
    ]
  },
  {
    id: "5",
    name: "মেয়েদের পোশাক",
    slug: "womens-clothing",
    icon: "👗",
    productCount: 3864,
    subcategories: [
      { id: "sb-5", name: "রেডিমেড থ্রিপিস", slug: "readymade-three-piece", productCount: 1099 },
      { id: "sb-29", name: "আনস্টিজ থ্রিপিস", slug: "unstitched-three-piece", productCount: 180 },
      { id: "sb-37", name: "গাউন & কুর্তি", slug: "gown-kurti", productCount: 120 },
      { id: "sb-18", name: "লেহেঙ্গা & পার্টি", slug: "lehenga-party", productCount: 111 },
      { id: "sb-21", name: "ওয়েস্টার্ন ড্রেস", slug: "western-dress", productCount: 5 },
      { id: "sb-26", name: "টিশার্ট & স্কার্ট", slug: "tshirt-skirt", productCount: 61 },
      { id: "sb-16", name: "ইনার & নাইটি", slug: "inner-nighty", productCount: 70 },
      { id: "sb-4", name: "শাড়ি", slug: "sharee", productCount: 1296 },
      { id: "sb-66", name: "হ্যান্ডপ্রিন্ট শাড়ি", slug: "handprint-sharee", productCount: 0 },
      { id: "sb-30", name: "ইন্ডিয়ান শাড়ী", slug: "indian-sharee", productCount: 80 },
      { id: "sb-64", name: "তাঁতের শাড়ী", slug: "tater-sharee", productCount: 257 },
      { id: "sb-38", name: "বোরকা", slug: "borka", productCount: 492 },
      { id: "sb-67", name: "হিজাব & নিকাব", slug: "hijab-niqab", productCount: 24 },
      { id: "sb-68", name: "সুন্নাতি ড্রেস", slug: "sunnati-dress", productCount: 15 },
    ]
  },
  {
    id: "6",
    name: "বেবি কালেকশন",
    slug: "baby-collection",
    icon: "👶",
    productCount: 297,
    subcategories: [
      { id: "sb-83", name: "বয়েজ টিশার্ট সেট", slug: "boys-tshirt-set", productCount: 160 },
      { id: "sb-84", name: "বেবি শার্ট", slug: "baby-shirt", productCount: 12 },
      { id: "sb-85", name: "বেবি পাঞ্জাবি", slug: "baby-panjabi", productCount: 0 },
      { id: "sb-86", name: "গার্লস টিশার্ট সেট", slug: "girls-tshirt-set", productCount: 14 },
      { id: "sb-100", name: "কিডস প্যান্ট", slug: "kids-pant", productCount: 0 },
      { id: "sb-87", name: "বেবি কামিজ", slug: "baby-kamiz", productCount: 0 },
      { id: "sb-39", name: "পরী ড্রেস", slug: "pori-dress", productCount: 49 },
      { id: "sb-69", name: "বেবি বোরখা", slug: "baby-borka", productCount: 62 },
      { id: "sb-28", name: "খেলনা & দোলনা", slug: "toys-cradle", productCount: 0 },
    ]
  },
  {
    id: "7",
    name: "হোম অ্যান্ড ডেকোর",
    slug: "home-decor",
    icon: "🏠",
    productCount: 123,
    subcategories: [
      { id: "sb-50", name: "রেগুলার বেডশীট", slug: "regular-bedsheet", productCount: 28 },
      { id: "sb-95", name: "ওয়াটারপ্রুফ বেডশিট", slug: "waterproof-bedsheet", productCount: 0 },
      { id: "sb-72", name: "রেগুলার ডাইনিং", slug: "regular-dining", productCount: 0 },
      { id: "sb-96", name: "ওয়াটারপ্রুফ ডাইনিং", slug: "waterproof-dining", productCount: 0 },
      { id: "sb-97", name: "কম্ফর্টার", slug: "comforter", productCount: 31 },
      { id: "sb-98", name: "এসি কাথা", slug: "ac-katha", productCount: 64 },
      { id: "sb-13", name: "গৃহ সজ্জা", slug: "home-decoration", productCount: 0 },
    ]
  },
  {
    id: "8",
    name: "ইলেকট্রনিক্স এবং গ্যাজেট",
    slug: "electronics-gadget",
    icon: "📱",
    productCount: 116,
    subcategories: [
      { id: "sb-7", name: "ফ্যান", slug: "fan", productCount: 5 },
      { id: "sb-11", name: "গ্যাজেটস", slug: "gadgets", productCount: 20 },
      { id: "sb-20", name: "ঘড়ি", slug: "watch", productCount: 34 },
      { id: "sb-22", name: "হেডফোন", slug: "headphone", productCount: 6 },
      { id: "sb-23", name: "স্মার্ট-ওয়াচ", slug: "smart-watch", productCount: 24 },
      { id: "sb-24", name: "পাওয়ার-ব্যাংক", slug: "power-bank", productCount: 10 },
      { id: "sb-25", name: "ক্যামেরা", slug: "camera", productCount: 1 },
      { id: "sb-27", name: "স্পিকার", slug: "speaker", productCount: 5 },
      { id: "df-trimmer", name: "ট্রিমার", slug: "trimmer", productCount: 9 },
    ]
  },
  {
    id: "9",
    name: "জুয়েলারি এন্ড এক্সেসরিজ",
    slug: "jewellery-accessories",
    icon: "💍",
    productCount: 4,
    subcategories: [
      { id: "sb-43", name: "ক্লিপ & ব্যান্ড", slug: "clip-band", productCount: 0 },
      { id: "sb-10", name: "এক্সেসরিজ", slug: "accessories", productCount: 0 },
      { id: "sb-71", name: "বিউটি কেয়ার", slug: "beauty-care", productCount: 0 },
      { id: "sb-74", name: "ন্যাচারাল কেয়ার", slug: "natural-care", productCount: 0 },
    ]
  },
  {
    id: "10",
    name: "কাপল এন্ড কম্বো",
    slug: "couple-combo",
    icon: "💑",
    productCount: 518,
    subcategories: [
      { id: "sb-6", name: "কাপল শাড়ী", slug: "couple-sharee", productCount: 426 },
      { id: "sb-58", name: "কাপল থ্রীপিস", slug: "couple-three-piece", productCount: 82 },
      { id: "sb-60", name: "শাড়ী কম্বো", slug: "sharee-combo", productCount: 15 },
      { id: "sb-61", name: "কাপল ঘড়ি", slug: "couple-watch", productCount: 0 },
      { id: "sb-62", name: "ঘড়ি কম্বো", slug: "watch-combo", productCount: 0 },
      { id: "sb-70", name: "গিফট আইটেম", slug: "gift-item", productCount: 0 },
      { id: "sb-88", name: "মিস্ট্রি বক্স", slug: "mystery-box", productCount: 0 },
    ]
  },
  {
    id: "11",
    name: "সিজোনাল প্রোডাক্ট",
    slug: "seasonal-products",
    icon: "☂️",
    productCount: 0,
    subcategories: [
      { id: "sb-9", name: "ছাতা", slug: "umbrella", productCount: 0 },
      { id: "sb-15", name: "রেইন কোট", slug: "rain-coat", productCount: 0 },
      { id: "sb-89", name: "কসাই টিশার্ট", slug: "kosai-tshirt", productCount: 0 },
    ]
  },
  {
    id: "12",
    name: "অন্যান্য ক্যাটেগরি",
    slug: "other-category",
    icon: "📦",
    productCount: 0,
    subcategories: [
      { id: "sb-90", name: "হোম কেয়ার", slug: "home-care", productCount: 0 },
      { id: "sb-91", name: "পার্সোনাল কেয়ার", slug: "personal-care", productCount: 0 },
      { id: "sb-94", name: "টয়স & স্পোর্টস", slug: "toys-sports", productCount: 0 },
    ]
  },
  {
    id: "13",
    name: "ব্যাগ কালেকশন",
    slug: "bag-collection",
    icon: "👜",
    productCount: 143,
    subcategories: [
      { id: "sb-40", name: "পার্স ব্যাগ", slug: "purse-bag", productCount: 59 },
      { id: "sb-8", name: "মেয়েদের ব্যাগ", slug: "ladies-bag", productCount: 84 },
      { id: "sb-14", name: "ছেলেদের ব্যাগ", slug: "mens-bag", productCount: 0 },
      { id: "sb-17", name: "বেবি ব্যাগ", slug: "baby-bag", productCount: 0 },
      { id: "sb-92", name: "ক্যারি ব্যাগ", slug: "carry-bag", productCount: 0 },
    ]
  },
];
