import { Link } from "react-router-dom";
import { Copy, MessageCircle, Share2, Coins } from "lucide-react";
import { toast } from "sonner";
import { bnNum } from "@/lib/affiliate";

/**
 * Universal affiliate share card on the product page: any logged-in
 * user shares their link and earns commission (default ৫%) on sales.
 * Guests are prompted to log in. Link building lives in ProductDetail
 * (it knows the selected design photo).
 */
export default function AffiliateShareCard({
  loggedIn,
  percent,
  link,
  productName,
  price,
}: {
  loggedIn: boolean;
  percent: number;
  link: string;
  productName: string;
  price: number;
}) {
  const earn = Math.round((price * percent) / 100);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("আপনার লিংক কপি হয়েছে! শেয়ার করুন, বিক্রি হলেই কমিশন পাবেন।");
    } catch {
      toast.error("কপি হয়নি — লিংকটা ধরে কপি করুন");
    }
  };
  const whatsapp = () => {
    const text = `🛒 ${productName}\n💰 দাম: ৳${price}\n\n${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };
  const facebook = () => {
    window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`,
      "_blank",
    );
  };

  return (
    <div className="mb-4 overflow-hidden rounded-2xl bg-gradient-to-br from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] p-4 text-white shadow-lg shadow-orange-500/25">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
          <Coins className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-base font-extrabold leading-tight">
            লিংক শেয়ার করে {bnNum(percent)}% কমিশন পান!
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-orange-50/95">
            আপনার লিংক থেকে কেউ এই প্রোডাক্ট কিনলেই প্রায় ৳{bnNum(earn)} কমিশন
            আপনার ব্যালেন্সে যোগ হবে। রিসেলার না হলেও চলবে — সবার জন্য।
          </p>
        </div>
      </div>
      {loggedIn ? (
        <>
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 backdrop-blur">
            <span className="min-w-0 flex-1 truncate text-xs font-medium">{link}</span>
            <button
              onClick={copy}
              className="flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-[#ff4b12] transition hover:bg-orange-50"
            >
              <Copy className="h-3.5 w-3.5" /> কপি
            </button>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              onClick={whatsapp}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#25d366] px-3 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-110"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </button>
            <button
              onClick={facebook}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#1877f2] px-3 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-110"
            >
              <Share2 className="h-4 w-4" /> Facebook
            </button>
          </div>
          <Link
            to="/dashboard/affiliate"
            className="mt-2.5 block text-center text-xs font-semibold text-orange-50 underline-offset-2 hover:underline"
          >
            আমার কমিশন ও ব্যালেন্স দেখুন →
          </Link>
        </>
      ) : (
        <Link
          to="/login"
          className="mt-3 flex min-h-[44px] items-center justify-center rounded-xl bg-white px-4 py-2.5 text-sm font-extrabold text-[#ff4b12] shadow-sm transition hover:bg-orange-50"
        >
          লগইন করে আপনার লিংক নিন
        </Link>
      )}
    </div>
  );
}
