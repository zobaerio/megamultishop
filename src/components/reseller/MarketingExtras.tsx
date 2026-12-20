import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Link2, Copy, Share2, Megaphone, ImageDown, Search, Loader2, MessageCircle } from "lucide-react";
import { SectionCard, fmtTk, inputCls, labelCls, ghostBtnCls, CHIPS } from "./resellerUi";

/**
 * Unit C — marketing extras on top of ResellerMarketing (coupons etc.):
 * username + legacy referral links, per-product link builder,
 * WhatsApp / Facebook / Messenger share, ready captions, product image
 * download via the download-image edge function, and a canvas-generated
 * gradient shop banner (PNG download, no screenshot needed).
 */
const db = supabase as any;

type P = { id: string; name: string; slug: string; price: number; discount_price: number | null; images: string[] | null };

export default function MarketingExtras({
  userId, username, shopName,
}: { userId: string; username: string | null; shopName: string | null }) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const legacyRef = userId.slice(0, 8);
  const mainRef = username || legacyRef;
  const shopLink = username ? `${origin}/reseller/${username}` : `${origin}/?ref=${legacyRef}`;
  const refLink = `${origin}/?ref=${mainRef}`;
  const legacyLink = `${origin}/?ref=${legacyRef}`;
  const inviteLink = `${origin}/become-reseller?ref=${mainRef}`;

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<P[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<P | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const copy = (text: string, msg = "লিংক কপি হয়েছে!") => {
    navigator.clipboard.writeText(text);
    toast.success(msg);
  };

  useEffect(() => {
    if (!query.trim()) { setResults([]); return; }
    const t = setTimeout(async () => {
      setSearching(true);
      const { data } = await db.from("products")
        .select("id, name, slug, price, discount_price, images")
        .ilike("name", `%${query.trim()}%`).limit(8);
      setResults(data || []);
      setSearching(false);
    }, 350);
    return () => clearTimeout(t);
  }, [query]);

  const productLink = selected ? `${origin}/product/${selected.slug}?ref=${mainRef}` : "";
  const productPrice = selected ? Number(selected.discount_price ?? selected.price) : 0;

  const shareText = (link: string, name?: string, price?: number) =>
    name
      ? `🛒 ${name}\n💰 দাম: ${fmtTk(price || 0)}\nসারাদেশে ক্যাশ অন ডেলিভারি!\nঅর্ডার করুন: ${link}`
      : `🛍️ ${shopName || "আমার শপ"} — Mega Multi Shop\nসারাদেশে ক্যাশ অন ডেলিভারিতে শপিং করুন!\n${link}`;

  const shareButtons = (link: string, name?: string, price?: number) => {
    const text = shareText(link, name, price);
    return (
      <div className="flex flex-wrap gap-1.5">
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700">
          <Share2 className="h-3 w-3" /> WhatsApp
        </a>
        <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700">
          <Share2 className="h-3 w-3" /> Facebook
        </a>
        <a href={`fb-messenger://share/?link=${encodeURIComponent(link)}`}
          target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-sky-500 to-violet-500 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:opacity-90">
          <MessageCircle className="h-3 w-3" /> Messenger
        </a>
        <button onClick={() => copy(link)} className={ghostBtnCls}>
          <Copy className="h-3 w-3" /> কপি
        </button>
      </div>
    );
  };

  const downloadImage = (p: P) => {
    const url = p.images?.[0];
    if (!url) return toast.error("এই পণ্যের ছবি নেই");
    const ext = url.split(/[?#]/)[0].match(/\.(jpe?g|png|webp|gif|avif)$/i)?.[1]?.toLowerCase() ?? "jpg";
    const filename = `${p.slug || "product"}.${ext === "jpeg" ? "jpg" : ext}`;
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
    const a = document.createElement("a");
    a.href = `${supabaseUrl}/functions/v1/download-image?url=${encodeURIComponent(url)}&name=${encodeURIComponent(filename)}`;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast.success("ছবি ডাউনলোড হচ্ছে...");
  };

  const captions = [
    `🔥 অফার! অফার! অফার!\n${shopName || "আমার শপ"} থেকে অর্ডার করুন সারাদেশে ক্যাশ অন ডেলিভারিতে 🚚\n👉 ${shopLink}`,
    `ঘরে বসেই শপিং করুন 🛍️ পণ্য হাতে পেয়ে টাকা পরিশোধ করুন!\nঅর্ডার লিংক: ${refLink}`,
    `✅ মানসম্মত পণ্য ✅ সাশ্রয়ী দাম ✅ দ্রুত ডেলিভারি\nআজই অর্ডার করুন: ${shopLink}`,
    selected
      ? `✨ ${selected.name}\n💰 মাত্র ${fmtTk(productPrice)}\n🚚 সারাদেশে ক্যাশ অন ডেলিভারি\n👉 ${productLink}`
      : `নতুন কালেকশন এসেছে! 🎉 দেখুন: ${shopLink}`,
  ];

  const drawBanner = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = canvas.width, H = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, "#f97316");
    grad.addColorStop(0.55, "#ef4444");
    grad.addColorStop(1, "#e11d48");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // soft circles
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    [[W - 90, 60, 130], [70, H - 40, 100], [W / 2, -60, 120]].forEach(([x, y, r]) => {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "bold 54px sans-serif";
    ctx.fillText(shopName || "আমার শপ", W / 2, 150, W - 80);
    ctx.font = "30px sans-serif";
    ctx.fillText("Mega Multi Shop • সারাদেশে ক্যাশ অন ডেলিভারি", W / 2, 210, W - 80);
    ctx.font = "bold 34px sans-serif";
    ctx.fillText("অর্ডার করুন আজই!", W / 2, 290);
    // link pill
    const link = shopLink.replace(/^https?:\/\//, "");
    ctx.font = "26px monospace";
    const tw = Math.min(ctx.measureText(link).width + 56, W - 60);
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.beginPath();
    ctx.roundRect((W - tw) / 2, 330, tw, 56, 28);
    ctx.fill();
    ctx.fillStyle = "#c2410c";
    ctx.fillText(link, W / 2, 367, tw - 32);
  };

  useEffect(() => { drawBanner(); });

  const downloadBanner = () => {
    drawBanner();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `${username || "my-shop"}-banner.png`;
    a.click();
    toast.success("ব্যানার ডাউনলোড হয়েছে — ফেসবুক/হোয়াটসঅ্যাপে পোস্ট করুন!");
  };

  const linkRow = (label: string, link: string) => (
    <div>
      <label className={labelCls}>{label}</label>
      <div className="flex gap-2">
        <input value={link} readOnly className={`${inputCls} bg-orange-50/60 text-xs`} />
        <button onClick={() => copy(link)} className={`${ghostBtnCls} shrink-0`}><Copy className="h-3.5 w-3.5" /> কপি</button>
      </div>
      <div className="mt-2">{shareButtons(link)}</div>
    </div>
  );

  return (
    <div className="min-w-0 max-w-full space-y-4">
      <SectionCard icon={Link2} chip={CHIPS[0]} title="আমার রেফারেল লিংক"
        sub={username ? "ইউজারনেম লিংক শেয়ার করুন — ক্লিক ও অর্ডার আপনার নামে জমা হবে" : "সেটিংসে ইউজারনেম সেট করলে সুন্দর শপ লিংক পাবেন"}>
        <div className="space-y-4">
          {linkRow(username ? "শপ লিংক" : "রেফারেল লিংক", shopLink)}
          {username && linkRow("রেফারেল লিংক (?ref=)", refLink)}
          {linkRow("বন্ধুকে রিসেলার হতে আমন্ত্রণ (জয়েন বোনাস)", inviteLink)}
          <p className="text-[11px] text-muted-foreground">
            🎁 এই লিংকে বন্ধু রিসেলার হিসেবে জয়েন করে অনুমোদিত হলেই আপনার ব্যালেন্সে <b className="text-orange-600">রেফারেল বোনাস</b> যোগ হবে (প্রতি বন্ধুর জন্য একবার)।
          </p>
          {username && (
            <p className="break-all text-[11px] text-muted-foreground">
              পুরনো লিংকও কাজ করবে: {legacyLink}
            </p>
          )}
        </div>
      </SectionCard>

      <SectionCard icon={Search} chip={CHIPS[1]} title="পণ্যের লিংক বানান" sub="পণ্য খুঁজে নিজের রেফারেল লিংকসহ শেয়ার করুন">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="পণ্যের নাম লিখুন..."
            className={`${inputCls} pl-9`} />
          {searching && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-orange-500" />}
        </div>
        {results.length > 0 && (
          <div className="mt-2 space-y-1.5">
            {results.map((p) => (
              <button key={p.id} onClick={() => { setSelected(p); setResults([]); setQuery(""); }}
                className="flex w-full items-center gap-3 rounded-xl bg-orange-50/60 px-3 py-2 text-left hover:bg-orange-100/70">
                {p.images?.[0] && <img src={p.images[0]} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" loading="lazy" />}
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{p.name}</span>
                <span className="shrink-0 text-sm font-semibold text-orange-600">{fmtTk(Number(p.discount_price ?? p.price))}</span>
              </button>
            ))}
          </div>
        )}
        {selected && (
          <div className="mt-4 rounded-2xl border border-orange-100 p-3">
            <div className="flex items-center gap-3">
              {selected.images?.[0] && <img src={selected.images[0]} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{selected.name}</p>
                <p className="text-sm font-bold text-orange-600">{fmtTk(productPrice)}</p>
              </div>
              {selected.images?.[0] && (
                <button onClick={() => downloadImage(selected)} className={`${ghostBtnCls} shrink-0`}>
                  <ImageDown className="h-3.5 w-3.5" /> ছবি ডাউনলোড
                </button>
              )}
            </div>
            <div className="mt-3 flex gap-2">
              <input value={productLink} readOnly className={`${inputCls} bg-orange-50/60 text-xs`} />
              <button onClick={() => copy(productLink)} className={`${ghostBtnCls} shrink-0`}><Copy className="h-3.5 w-3.5" /> কপি</button>
            </div>
            <div className="mt-2">{shareButtons(productLink, selected.name, productPrice)}</div>
          </div>
        )}
      </SectionCard>

      <SectionCard icon={Megaphone} chip={CHIPS[2]} title="রেডি ক্যাপশন" sub="কপি করে ফেসবুক/হোয়াটসঅ্যাপ পোস্টে বসান">
        <div className="grid grid-cols-[minmax(0,1fr)] min-w-0 gap-3 sm:grid-cols-2">
          {captions.map((c, i) => (
            <div key={i} className="flex min-w-0 flex-col rounded-2xl bg-orange-50/60 p-3">
              <p className="min-w-0 flex-1 whitespace-pre-line break-all text-sm text-foreground [overflow-wrap:anywhere]">{c}</p>
              <button onClick={() => copy(c, "ক্যাপশন কপি হয়েছে!")} className={`${ghostBtnCls} mt-3 self-start`}>
                <Copy className="h-3.5 w-3.5" /> ক্যাপশন কপি
              </button>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard icon={ImageDown} chip={CHIPS[3]} title="শপ ব্যানার" sub="আপনার শপের নাম ও লিংকসহ ব্যানার ছবি ডাউনলোড করুন">
        <canvas ref={canvasRef} width={1080} height={450}
          className="w-full rounded-2xl ring-1 ring-orange-100" style={{ aspectRatio: "1080 / 450" }} />
        <button onClick={downloadBanner} className={`${ghostBtnCls} mt-3`}>
          <ImageDown className="h-4 w-4" /> ব্যানার PNG ডাউনলোড
        </button>
      </SectionCard>
    </div>
  );
}
