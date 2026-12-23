import { useState } from "react";
import { LOGO_WIDE_URL } from "@/lib/brandAssets";
import { Link } from "react-router-dom";
import {
  ShoppingBag,
  Phone,
  Mail,
  MapPin,
  Facebook,
  Youtube,
  Instagram,
  Send,
  ShieldCheck,
  Truck,
  RotateCcw,
  Headset,
} from "lucide-react";
import { toast } from "sonner";
import AppDownloadButton from "@/components/layout/AppDownloadButton";

export default function Footer() {
  const [email, setEmail] = useState("");

  const handleNewsletter = (e: React.FormEvent) => {
    e.preventDefault();
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      toast.error("সঠিক ইমেইল ঠিকানা দিন");
      return;
    }
    setEmail("");
    toast.success("ধন্যবাদ! অফারের আপডেট পেতে সাবস্ক্রাইব করেছেন।");
  };

  return (
    <footer className="mt-12 bg-gradient-dark pb-16 text-white/75 lg:pb-0">
      {/* Newsletter band */}
      <div className="border-b border-white/10">
        <div className="container flex flex-col items-center gap-4 py-8 sm:flex-row sm:justify-between">
          <div className="text-center sm:text-left">
            <h3 className="font-display text-lg font-extrabold text-white sm:text-xl">
              অফার আর নতুন প্রোডাক্টের খবর পান প্রথমে
            </h3>
            <p className="mt-1 text-sm text-white/60">
              সাবস্ক্রাইব করুন — স্প্যাম নয়, শুধু সেরা ডিল।
            </p>
          </div>
          <form onSubmit={handleNewsletter} className="flex w-full max-w-md items-center rounded-full bg-white/10 p-1.5 ring-1 ring-white/20 backdrop-blur focus-within:ring-amber-400">
            <Mail className="ml-2 h-4 w-4 shrink-0 text-white/60" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="আপনার ইমেইল ঠিকানা"
              className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-white placeholder:text-white/50 focus:outline-none"
            />
            <button
              type="submit"
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-primary px-4 py-2 text-xs font-bold text-white transition-opacity hover:opacity-90"
            >
              <Send className="h-3.5 w-3.5" />
              Subscribe
            </button>
          </form>
        </div>
      </div>

      <div className="container py-10">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          {/* Brand */}
          <div className="lg:col-span-2">
            <Link to="/" className="flex items-center gap-3" aria-label="Mega Multi Shop — হোম">
              <span className="inline-flex rounded-xl bg-white px-3 py-2">
                <img
                  src={LOGO_WIDE_URL}
                  alt="MegaMultiShop"
                  width={1240}
                  height={232}
                  loading="lazy"
                  className="h-10 w-auto object-contain"
                />
              </span>
            </Link>
            <p className="mt-3 max-w-sm text-sm leading-relaxed">
              বাংলাদেশের প্রিমিয়ার মাল্টি-ভেন্ডর মার্কেটপ্লেস। মানসম্মত প্রোডাক্ট,
              সেরা দাম, সারাদেশে দ্রুত ডেলিভারি — ক্যাশ অন ডেলিভারি সুবিধাসহ।
            </p>
            <div className="mt-4 flex gap-2">
              {[
                { icon: Facebook, label: "Facebook", href: "https://www.facebook.com/megamultishop" },
                { icon: Youtube, label: "YouTube", href: "https://www.youtube.com/@megamultishop" },
                { icon: Instagram, label: "Instagram", href: "https://www.instagram.com/megamultishop" },
              ].map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={s.label}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/80 ring-1 ring-white/15 transition-all hover:bg-gradient-primary hover:text-white"
                >
                  <s.icon className="h-4 w-4" />
                </a>
              ))}
            </div>
            <div className="mt-5">
              <AppDownloadButton showInstalled className="inline-flex items-center gap-2 rounded-xl bg-gradient-primary px-4 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90" />
            </div>
          </div>

          {/* Shop */}
          <div>
            <h4 className="mb-3 font-display font-bold text-white">Shop</h4>
            <ul className="space-y-2 text-sm">
              <li><Link to="/products" className="transition-colors hover:text-amber-400">All Products</Link></li>
              <li><Link to="/brands" className="transition-colors hover:text-amber-400">Brands (ব্র্যান্ড)</Link></li>
              <li><Link to="/gift-cards" className="transition-colors hover:text-amber-400">Gift Cards (গিফট কার্ড)</Link></li>
              <li><Link to="/category/womens-clothing" className="transition-colors hover:text-amber-400">মেয়েদের পোশাক</Link></li>
              <li><Link to="/category/mens-clothing" className="transition-colors hover:text-amber-400">ছেলেদের পোশাক</Link></li>
              <li><Link to="/category/gents-winter" className="transition-colors hover:text-amber-400">জেন্টস উইন্টার</Link></li>
              <li><Link to="/cart" className="transition-colors hover:text-amber-400">Cart</Link></li>
              <li><Link to="/wishlist" className="transition-colors hover:text-amber-400">Wishlist</Link></li>
            </ul>
          </div>

          {/* Customer service */}
          <div>
            <h4 className="mb-3 font-display font-bold text-white">Customer Service</h4>
            <ul className="space-y-2 text-sm">
              <li><Link to="/track-order" className="transition-colors hover:text-amber-400">Track Order</Link></li>
              <li><Link to="/about" className="transition-colors hover:text-amber-400">About Us</Link></li>
              <li><Link to="/contact" className="transition-colors hover:text-amber-400">Contact Us</Link></li>
              <li><Link to="/privacy-policy" className="transition-colors hover:text-amber-400">Privacy Policy</Link></li>
              <li><Link to="/terms" className="transition-colors hover:text-amber-400">Terms & Conditions</Link></li>
              <li><Link to="/return-policy" className="transition-colors hover:text-amber-400">Return & Refund Policy</Link></li>
              <li><Link to="/shipping-policy" className="transition-colors hover:text-amber-400">Shipping Policy</Link></li>
              <li><Link to="/cancellation-policy" className="transition-colors hover:text-amber-400">Cancellation Policy</Link></li>
              <li><Link to="/faq" className="transition-colors hover:text-amber-400">FAQ</Link></li>
              <li><Link to="/disclaimer" className="transition-colors hover:text-amber-400">Disclaimer</Link></li>
              <li><Link to="/reseller-program" className="transition-colors hover:text-amber-400">Reseller Program 💰</Link></li>
              <li><Link to="/become-reseller" className="transition-colors hover:text-amber-400">Become a Reseller 💰</Link></li>
              <li><Link to="/login" className="transition-colors hover:text-amber-400">Login / Register</Link></li>
            </ul>
          </div>

          {/* Contact + payment */}
          <div>
            <h4 className="mb-3 font-display font-bold text-white">যোগাযোগ</h4>
            <ul className="space-y-2.5 text-sm">
              <li className="flex items-start gap-2">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>+880 1623-334842</span>
              </li>
              <li className="flex items-start gap-2">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span className="min-w-0 break-all">support@megamultishop.com</span>
              </li>
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>সাতক্ষীরা, খুলনা, বাংলাদেশ</span>
              </li>
            </ul>
            <h4 className="mb-2 mt-5 font-display font-bold text-white">Payment Methods</h4>
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              {["bKash", "Nagad", "Rocket", "COD"].map((p) => (
                <span key={p} className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-white/85">
                  {p}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Trust strip */}
        <div className="mt-10 grid grid-cols-2 gap-3 border-t border-white/10 pt-6 md:grid-cols-4">
          {[
            { icon: Truck, title: "Fast Delivery", desc: "সারাদেশে ২–৫ দিনে" },
            { icon: ShieldCheck, title: "Secure Payment", desc: "bKash, Nagad & COD" },
            { icon: RotateCcw, title: "Easy Returns", desc: "৭ দিনের রিটার্ন পলিসি" },
            { icon: Headset, title: "24/7 Support", desc: "সবসময় আপনার পাশে" },
          ].map((b) => (
            <div key={b.title} className="flex items-center gap-3 rounded-2xl bg-white/5 px-4 py-3 ring-1 ring-white/10">
              <b.icon className="h-6 w-6 shrink-0 text-amber-400" />
              <div>
                <p className="text-sm font-bold text-white">{b.title}</p>
                <p className="text-xs text-white/60">{b.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-6 text-center text-xs text-white/50 sm:flex-row sm:text-left">
          <p>
            <Link to="/admin" className="transition-colors hover:text-amber-400">©</Link> 2026 Mega Multi Shop. All rights reserved.
          </p>
          <p>
            Developed by{" "}
            <a
              href="https://zobaer-io.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-amber-400"
            >
              MD Zobaer Hasan
            </a>
          </p>
          <p>Made with ❤️ in Bangladesh</p>
        </div>
      </div>
    </footer>
  );
}
