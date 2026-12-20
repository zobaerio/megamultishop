import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { UserRound, Store, Landmark, KeyRound, Loader2, ImagePlus, ShieldAlert, Target } from "lucide-react";
import { WITHDRAWAL_METHOD_LABELS } from "@/lib/resellerWithdrawal";
import { slugifyUsername } from "@/lib/resellerProgram";
import { SectionCard, StatusPill, inputCls, labelCls, primaryBtnCls, ghostBtnCls, CHIPS } from "./resellerUi";

/**
 * Unit C — Profile / Settings.
 * Personal info + avatar, shop name/description/username (slug-validated,
 * uniqueness checked), monthly target, saved payment method (stored on
 * reseller_registrations.payment_method/payment_details and used to
 * prefill withdrawals), password change, suspended-account banner.
 */
const db = supabase as any;
const USERNAME_RE = /^[a-z0-9][a-z0-9-]{2,29}$/;

export default function ResellerSettings({
  userId, email, onSaved,
}: { userId: string; email: string; onSaved?: () => void }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [isSuspended, setIsSuspended] = useState(false);
  const [personal, setPersonal] = useState({ full_name: "", phone: "", address: "", avatar_url: "" });
  const [shop, setShop] = useState({ shop_name: "", username: "", description: "", banner_url: "", monthly_target: "" });
  const [payment, setPayment] = useState({ method: "bkash", details: "" });
  const [regId, setRegId] = useState<string | null>(null);
  const [password, setPassword] = useState({ next: "", confirm: "" });

  const load = useCallback(async () => {
    const [{ data: p }, { data: reg }] = await Promise.all([
      db.from("profiles")
        .select("full_name, phone, address, avatar_url, shop_name, username, description, banner_url, is_suspended, monthly_target")
        .eq("user_id", userId).maybeSingle(),
      db.from("reseller_registrations")
        .select("id, payment_method, payment_details")
        .eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (p) {
      setPersonal({ full_name: p.full_name || "", phone: p.phone || "", address: p.address || "", avatar_url: p.avatar_url || "" });
      setShop({
        shop_name: p.shop_name || "", username: p.username || "", description: p.description || "",
        banner_url: p.banner_url || "", monthly_target: p.monthly_target != null ? String(p.monthly_target) : "",
      });
      setIsSuspended(!!p.is_suspended);
    }
    if (reg) {
      setRegId(reg.id);
      setPayment({ method: reg.payment_method || "bkash", details: reg.payment_details || "" });
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  const [uploading, setUploading] = useState<"avatar" | "banner" | null>(null);

  const uploadImage = async (file: File, kind: "avatar" | "banner") => {
    if (!file.type.startsWith("image/")) return toast.error("শুধু ছবির ফাইল আপলোড করা যাবে");
    if (file.size > 5 * 1024 * 1024) return toast.error("ছবি ৫MB-এর কম হতে হবে");
    setUploading(kind);
    const path = `${kind}s/${userId}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_")}`;
    const { error } = await supabase.storage.from("product-images").upload(path, file, { upsert: false, contentType: file.type });
    if (error) {
      setUploading(null);
      return toast.error(`ছবি আপলোড হয়নি: ${error.message}`);
    }
    const { data } = supabase.storage.from("product-images").getPublicUrl(path);
    const url = `${data.publicUrl}?v=${Date.now()}`;
    if (kind === "avatar") setPersonal((f) => ({ ...f, avatar_url: url }));
    else setShop((f) => ({ ...f, banner_url: url }));
    // Persist immediately so the picture is set even without pressing Save.
    const col = kind === "avatar" ? "avatar_url" : "banner_url";
    const { error: saveError } = await db.from("profiles").update({ [col]: url }).eq("user_id", userId);
    setUploading(null);
    if (saveError) return toast.error(`ছবি আপলোড হয়েছে কিন্তু সেভ হয়নি: ${saveError.message} — সেভ বাটনে চাপ দিন`);
    toast.success(kind === "avatar" ? "প্রোফাইল ছবি বসানো হয়েছে" : "ব্যানার ছবি বসানো হয়েছে");
    onSaved?.();
  };

  const savePersonal = async () => {
    setSaving("personal");
    const { error } = await db.from("profiles").update({
      full_name: personal.full_name.trim() || null,
      phone: personal.phone.trim() || null,
      address: personal.address.trim() || null,
      avatar_url: personal.avatar_url.trim() || null,
    }).eq("user_id", userId);
    setSaving(null);
    if (error) return toast.error(error.message);
    toast.success("ব্যক্তিগত তথ্য সেভ হয়েছে");
    onSaved?.();
  };

  const saveShop = async () => {
    const username = shop.username.trim().toLowerCase();
    if (username && !USERNAME_RE.test(username)) {
      return toast.error("ইউজারনেম ৩–৩০ অক্ষরের হতে হবে: ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন (-)");
    }
    const target = shop.monthly_target.trim() === "" ? null : Number(shop.monthly_target);
    if (target !== null && (!Number.isFinite(target) || target < 0)) return toast.error("মাসিক টার্গেট সঠিক সংখ্যায় দিন");
    setSaving("shop");
    if (username) {
      const { data: taken } = await db.from("reseller_shops").select("user_id").eq("username", username).maybeSingle();
      if (taken && taken.user_id !== userId) {
        setSaving(null);
        return toast.error("এই ইউজারনেমটি ইতিমধ্যে অন্য কেউ ব্যবহার করছেন");
      }
    }
    const { error } = await db.from("profiles").update({
      shop_name: shop.shop_name.trim() || null,
      username: username || null,
      description: shop.description.trim() || null,
      banner_url: shop.banner_url.trim() || null,
      monthly_target: target,
    }).eq("user_id", userId);
    setSaving(null);
    if (error) {
      return toast.error(/duplicate|unique/i.test(error.message) ? "এই ইউজারনেমটি ইতিমধ্যে ব্যবহৃত হচ্ছে" : error.message);
    }
    toast.success("শপের তথ্য সেভ হয়েছে");
    onSaved?.();
  };

  const savePayment = async () => {
    if (!regId) return toast.error("রেজিস্ট্রেশন তথ্য পাওয়া যায়নি — সাপোর্টে যোগাযোগ করুন");
    if (!payment.details.trim()) return toast.error("অ্যাকাউন্ট নম্বর / বিবরণ দিন");
    setSaving("payment");
    const { error } = await db.from("reseller_registrations")
      .update({ payment_method: payment.method, payment_details: payment.details.trim() })
      .eq("id", regId);
    setSaving(null);
    if (error) return toast.error(error.message);
    toast.success("পেমেন্ট তথ্য সেভ হয়েছে — উত্তোলনের সময় স্বয়ংক্রিয়ভাবে বসবে");
    onSaved?.();
  };

  const changePassword = async () => {
    if (password.next.length < 6) return toast.error("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে");
    if (password.next !== password.confirm) return toast.error("দুটি পাসওয়ার্ড মিলছে না");
    setSaving("password");
    const { error } = await supabase.auth.updateUser({ password: password.next });
    setSaving(null);
    if (error) return toast.error(error.message);
    toast.success("পাসওয়ার্ড পরিবর্তন হয়েছে");
    setPassword({ next: "", confirm: "" });
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>;

  return (
    <div className="space-y-4">
      {isSuspended && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
          <p><b>আপনার অ্যাকাউন্ট স্থগিত (suspended) আছে।</b> নতুন অর্ডার/কমিশন বন্ধ থাকতে পারে — বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।</p>
        </div>
      )}

      <SectionCard icon={UserRound} chip={CHIPS[0]} title="ব্যক্তিগত তথ্য" sub={email}>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {personal.avatar_url
            ? <img src={personal.avatar_url} alt="" className="h-16 w-16 rounded-2xl object-cover ring-2 ring-orange-100" />
            : <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-500 text-xl font-bold text-white">
                {(personal.full_name || "?").slice(0, 1)}
              </span>}
          <label className={`${ghostBtnCls} cursor-pointer ${uploading === "avatar" ? "pointer-events-none opacity-60" : ""}`}>
            {uploading === "avatar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            {uploading === "avatar" ? "আপলোড হচ্ছে…" : "প্রোফাইল ছবি আপলোড"}
            <input type="file" accept="image/*" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) uploadImage(f, "avatar"); }} />
          </label>
          <StatusPill tone={isSuspended ? "red" : "green"}>{isSuspended ? "স্থগিত" : "সক্রিয় অ্যাকাউন্ট"}</StatusPill>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>পুরো নাম</label>
            <input value={personal.full_name} onChange={(e) => setPersonal({ ...personal, full_name: e.target.value })} className={inputCls} maxLength={100} />
          </div>
          <div>
            <label className={labelCls}>মোবাইল নম্বর</label>
            <input value={personal.phone} onChange={(e) => setPersonal({ ...personal, phone: e.target.value })} className={inputCls} placeholder="01XXXXXXXXX" maxLength={20} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>ঠিকানা</label>
            <input value={personal.address} onChange={(e) => setPersonal({ ...personal, address: e.target.value })} className={inputCls} maxLength={300} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>ছবির লিংক (URL) — আপলোড না হলে</label>
            <input value={personal.avatar_url} onChange={(e) => setPersonal({ ...personal, avatar_url: e.target.value })} className={inputCls} placeholder="https://…" />
          </div>
        </div>
        <button onClick={savePersonal} disabled={saving === "personal"} className={`${primaryBtnCls} mt-4`}>
          {saving === "personal" && <Loader2 className="h-4 w-4 animate-spin" />} সেভ করুন
        </button>
      </SectionCard>

      <SectionCard icon={Store} chip={CHIPS[1]} title="শপের তথ্য" sub="আপনার পাবলিক শপ পেজে যা দেখাবে">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>শপের নাম</label>
            <input value={shop.shop_name} onChange={(e) => setShop({ ...shop, shop_name: e.target.value })}
              className={inputCls} placeholder="যেমন: রহিমের ফ্যাশন হাউজ" maxLength={60} />
          </div>
          <div>
            <label className={labelCls}>ইউজারনেম (শপ লিংক)</label>
            <div className="flex gap-2">
              <input value={shop.username}
                onChange={(e) => setShop({ ...shop, username: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })}
                className={inputCls} placeholder="rahim-fashion" maxLength={30} />
              {!shop.username && shop.shop_name && slugifyUsername(shop.shop_name) && (
                <button onClick={() => setShop({ ...shop, username: slugifyUsername(shop.shop_name) })} className={`${ghostBtnCls} shrink-0`}>
                  সাজেস্ট করুন
                </button>
              )}
            </div>
            <p className="mt-1 break-all text-[11px] text-muted-foreground">
              লিংক: {typeof window !== "undefined" ? window.location.origin : ""}/reseller/{shop.username || "username"}
            </p>
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>শপের বিবরণ</label>
            <textarea value={shop.description} onChange={(e) => setShop({ ...shop, description: e.target.value })}
              className={inputCls} rows={3} maxLength={1000} placeholder="আপনার শপ সম্পর্কে ক্রেতাদের জানান…" />
          </div>
          <div>
            <label className={labelCls}>ব্যানার ছবি</label>
            <div className="flex flex-wrap items-center gap-2">
              <label className={`${ghostBtnCls} cursor-pointer`}>
                <ImagePlus className="h-4 w-4" /> ব্যানার আপলোড
                <input type="file" accept="image/*" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) uploadImage(f, "banner"); }} />
              </label>
              {shop.banner_url && <img src={shop.banner_url} alt="" className="h-10 w-20 rounded-lg object-cover ring-1 ring-orange-100" />}
            </div>
            <input value={shop.banner_url} onChange={(e) => setShop({ ...shop, banner_url: e.target.value })}
              className={`${inputCls} mt-2`} placeholder="অথবা ব্যানারের লিংক (URL)" />
          </div>
          <div>
            <label className={labelCls}><Target className="mr-1 inline h-3.5 w-3.5 text-orange-500" />মাসিক বিক্রির টার্গেট (৳)</label>
            <input type="number" inputMode="numeric" value={shop.monthly_target}
              onChange={(e) => setShop({ ...shop, monthly_target: e.target.value })} className={inputCls} placeholder="50000" />
            <p className="mt-1 text-[11px] text-muted-foreground">ওভারভিউতে টার্গেটের অগ্রগতি দেখা যাবে।</p>
          </div>
        </div>
        <button onClick={saveShop} disabled={saving === "shop"} className={`${primaryBtnCls} mt-4`}>
          {saving === "shop" && <Loader2 className="h-4 w-4 animate-spin" />} শপের তথ্য সেভ করুন
        </button>
      </SectionCard>

      <SectionCard icon={Landmark} chip={CHIPS[2]} title="সেভ করা পেমেন্ট তথ্য" sub="উত্তোলনের সময় স্বয়ংক্রিয়ভাবে বসবে">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>পদ্ধতি</label>
            <select value={payment.method} onChange={(e) => setPayment({ ...payment, method: e.target.value })} className={inputCls}>
              {Object.entries(WITHDRAWAL_METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>অ্যাকাউন্ট নম্বর / বিবরণ</label>
            <input value={payment.details} onChange={(e) => setPayment({ ...payment, details: e.target.value })}
              className={inputCls} placeholder="01XXXXXXXXX" maxLength={200} />
          </div>
        </div>
        <button onClick={savePayment} disabled={saving === "payment"} className={`${primaryBtnCls} mt-4`}>
          {saving === "payment" && <Loader2 className="h-4 w-4 animate-spin" />} পেমেন্ট তথ্য সেভ করুন
        </button>
      </SectionCard>

      <SectionCard icon={KeyRound} chip={CHIPS[3]} title="পাসওয়ার্ড পরিবর্তন">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>নতুন পাসওয়ার্ড</label>
            <input type="password" value={password.next} onChange={(e) => setPassword({ ...password, next: e.target.value })} className={inputCls} autoComplete="new-password" />
          </div>
          <div>
            <label className={labelCls}>আবার লিখুন</label>
            <input type="password" value={password.confirm} onChange={(e) => setPassword({ ...password, confirm: e.target.value })} className={inputCls} autoComplete="new-password" />
          </div>
        </div>
        <button onClick={changePassword} disabled={saving === "password"} className={`${primaryBtnCls} mt-4`}>
          {saving === "password" && <Loader2 className="h-4 w-4 animate-spin" />} পাসওয়ার্ড বদলান
        </button>
      </SectionCard>
    </div>
  );
}
