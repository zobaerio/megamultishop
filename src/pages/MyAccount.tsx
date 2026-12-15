import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { User, Package, MapPin, Phone, Mail, Save, Loader2, Lock, Coins, Bell, BellRing, LayoutDashboard } from "lucide-react";
import LoyaltyTab from "@/components/account/LoyaltyTab";
import SubscriptionsTab from "@/components/account/SubscriptionsTab";
import PushToggle from "@/components/pwa/PushToggle";
import DeliveryInfo from "@/components/orders/DeliveryInfo";
import BackButton from "@/components/ui/BackButton";
import ResellerEntryCard from "@/components/account/ResellerEntryCard";
import {
  BD_MOBILE_HINT,
  checkPasswordStrength,
  isStrongPassword,
  isValidBdMobile,
  normalizeBdMobile,
} from "@/lib/authValidation";

export default function MyAccount() {
  const { user, profile, isAdmin, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"profile" | "orders" | "loyalty" | "subscriptions" | "notifications">("profile");

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login");
    }
  }, [authLoading, user, navigate]);

  if (authLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return null;

  const name = profile?.full_name || user.email?.split("@")[0] || "গ্রাহক";
  const joined = user.created_at
    ? new Date(user.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : "";

  return (
    <div className="container py-4 sm:py-6 max-w-4xl mx-auto">
     <div className="mms-account p-3 pb-6 sm:p-5 sm:pb-8">
      <BackButton />
      {/* Premium header card */}
      <div className="mms-rise relative mb-4 overflow-hidden rounded-3xl bg-gradient-to-br from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] p-5 text-white shadow-xl shadow-orange-500/30 sm:p-6">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/15 blur-2xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-44 w-44 rounded-full bg-rose-300/25 blur-2xl" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-4">
          {profile?.avatar_url ? (
            <img src={profile.avatar_url} alt={name} className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white/70 shadow-lg sm:h-16 sm:w-16" />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/20 font-display text-xl font-bold ring-2 ring-white/70 shadow-lg backdrop-blur sm:h-16 sm:w-16 sm:text-2xl" aria-hidden>
              {name.trim().charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-[9rem] flex-1">
            <h1 className="font-display text-lg font-bold leading-tight sm:text-2xl">My Account</h1>
            <p className="mt-0.5 truncate text-xs text-orange-50/95 sm:text-sm">
              {name} • {user.email}{joined && ` • যোগ দিয়েছেন ${joined}`}
            </p>
            <span className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold backdrop-blur">
              অ্যাকাউন্ট সক্রিয়
            </span>
          </div>
          <button onClick={() => navigate("/dashboard")}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-bold text-[#ff4b12] shadow-md transition hover:bg-orange-50 max-sm:w-full max-sm:justify-center">
            <LayoutDashboard className="h-4 w-4" /> ড্যাশবোর্ড
          </button>
        </div>
      </div>
      {isAdmin && (
        <button onClick={() => navigate("/admin")}
          className="mms-rise mb-4 flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-[#241016] to-[#3a1420] p-4 text-left text-white shadow-lg shadow-rose-900/25 transition hover:brightness-125">
          <LayoutDashboard className="h-6 w-6 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-display text-base font-bold">Admin Panel</span>
            <span className="block text-xs text-orange-100">অ্যাডমিন ড্যাশবোর্ড খুলুন — অর্ডার, প্রোডাক্ট, রিসেলার ব্যবস্থাপনা</span>
          </span>
        </button>
      )}

      <ResellerEntryCard />

      <div className="mms-no-scrollbar -mx-3 mb-5 flex gap-2 overflow-x-auto px-3 pb-1 sm:-mx-5 sm:px-5">
        {[
          { id: "profile" as const, label: "Profile", icon: User },
          { id: "orders" as const, label: "Order History", icon: Package },
          { id: "loyalty" as const, label: "Loyalty Points", icon: Coins },
          { id: "subscriptions" as const, label: "সাবস্ক্রিপশন", icon: BellRing },
          { id: "notifications" as const, label: "নোটিফিকেশন", icon: Bell },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === tab.id
                ? "bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] text-white shadow-md shadow-orange-500/35"
                : "mms-account-card bg-white text-foreground hover:text-[#ff4b12]"
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "profile" && <ProfileTab user={user} profile={profile} />}
      {activeTab === "orders" && <OrdersTab userId={user.id} />}
      {activeTab === "loyalty" && <LoyaltyTab userId={user.id} />}
      {activeTab === "subscriptions" && <SubscriptionsTab userId={user.id} />}
      {activeTab === "notifications" && <PushToggle userId={user.id} />}
     </div>
    </div>
  );
}

const DIVISIONS = [
  "Dhaka", "Chattogram", "Khulna", "Rajshahi", "Barishal", "Sylhet", "Rangpur", "Mymensingh",
];

function ProfileTab({ user, profile }: { user: any; profile: any }) {
  const { refreshProfile, updatePassword } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    address: "",
    avatar_url: "",
    date_of_birth: "",
    gender: "",
    area: "",
    district: "",
    division: "",
    postal_code: "",
  });
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ next: "", confirm: "" });
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name || "",
        phone: profile.phone || "",
        address: profile.address || "",
        avatar_url: profile.avatar_url || "",
        date_of_birth: profile.date_of_birth || "",
        gender: profile.gender || "",
        area: profile.area || "",
        district: profile.district || "",
        division: profile.division || "",
        postal_code: profile.postal_code || "",
      });
    }
  }, [profile]);

  const handlePhoto = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("শুধু ছবি আপলোড করুন");
      return;
    }
    if (file.size > 400 * 1024) {
      toast.error("ছবির সাইজ ৪০০KB এর কম হতে হবে");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, avatar_url: String(reader.result) }));
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (!form.full_name.trim()) {
      toast.error("নাম দিতে হবে");
      return;
    }
    if (form.phone && !isValidBdMobile(form.phone)) {
      toast.error(`সঠিক মোবাইল নম্বর দিন — ${BD_MOBILE_HINT}`);
      return;
    }
    setSaving(true);
    const payload = {
      user_id: user.id,
      full_name: form.full_name.trim().slice(0, 100),
      phone: form.phone ? normalizeBdMobile(form.phone) : null,
      address: form.address.trim().slice(0, 500) || null,
      avatar_url: form.avatar_url || null,
      date_of_birth: form.date_of_birth || null,
      gender: form.gender || null,
      area: form.area.trim().slice(0, 100) || null,
      district: form.district.trim().slice(0, 100) || null,
      division: form.division || null,
      postal_code: form.postal_code.trim().slice(0, 10) || null,
    };

    const { error, count } = await supabase
      .from("profiles")
      .update(payload, { count: "exact" })
      .eq("user_id", user.id);

    if (error) {
      toast.error(error.message);
    } else if (!count) {
      const { error: insertError } = await supabase.from("profiles").insert(payload);
      if (insertError) toast.error(insertError.message);
      else {
        toast.success("প্রোফাইল সেভ হয়েছে!");
        await refreshProfile();
      }
    } else {
      toast.success("প্রোফাইল আপডেট হয়েছে!");
      await refreshProfile();
    }
    setSaving(false);
  };

  const handlePasswordChange = async () => {
    if (!isStrongPassword(pw.next)) {
      toast.error(checkPasswordStrength(pw.next).problems[0]);
      return;
    }
    if (pw.next !== pw.confirm) {
      toast.error("পাসওয়ার্ড দুটি মিলছে না");
      return;
    }
    setPwSaving(true);
    const { error } = await updatePassword(pw.next);
    setPwSaving(false);
    if (error) toast.error(error.message);
    else {
      toast.success("পাসওয়ার্ড পরিবর্তন হয়েছে!");
      setPw({ next: "", confirm: "" });
    }
  };

  const field = "w-full px-3.5 py-2.5 rounded-xl border border-orange-100 bg-white text-foreground shadow-sm focus:outline-none text-sm";

  return (
    <div className="space-y-6">
      <div className="mms-account-card mms-rise bg-white rounded-3xl border border-orange-100 p-4 sm:p-6 space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-border">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="relative w-16 h-16 shrink-0 rounded-full overflow-hidden ring-2 ring-orange-200 shadow-md flex items-center justify-center bg-gradient-to-br from-orange-100 to-rose-100"
            aria-label="প্রোফাইল ছবি পরিবর্তন করুন"
          >
            {form.avatar_url ? (
              <img src={form.avatar_url} alt="আপনার প্রোফাইল ছবি" className="w-full h-full object-cover" />
            ) : (
              <User className="w-6 h-6 text-primary" />
            )}
            <span className="absolute bottom-0 inset-x-0 bg-foreground/60 text-[9px] text-background py-0.5">
              বদলান
            </span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => handlePhoto(e.target.files?.[0])} />
          <div className="min-w-0">
            <p className="font-medium text-foreground truncate">{form.full_name || "User"}</p>
            <p className="text-sm text-muted-foreground flex items-center gap-1 truncate">
              <Mail className="w-3.5 h-3.5 flex-shrink-0" /> {user.email}
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="flex items-center gap-1.5 text-sm font-medium text-foreground mb-1">
              <User className="w-3.5 h-3.5" /> পূর্ণ নাম
            </label>
            <input
              type="text"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className={field}
              placeholder="আপনার নাম"
              maxLength={100}
            />
          </div>
          <div>
            <label className="flex items-center gap-1.5 text-sm font-medium text-foreground mb-1">
              <Phone className="w-3.5 h-3.5" /> মোবাইল নম্বর
            </label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className={field}
              placeholder={BD_MOBILE_HINT}
              maxLength={20}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">ইমেইল (পরিবর্তনযোগ্য নয়)</label>
            <input type="email" value={user.email} readOnly className={`${field} opacity-70 cursor-not-allowed`} />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">জন্ম তারিখ</label>
            <input
              type="date"
              value={form.date_of_birth}
              onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
              className={field}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">লিঙ্গ</label>
            <select
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className={field}
            >
              <option value="">নির্বাচন করুন</option>
              <option value="male">পুরুষ</option>
              <option value="female">মহিলা</option>
              <option value="other">অন্যান্য</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-1.5 text-sm font-medium text-foreground mb-1">
              <MapPin className="w-3.5 h-3.5" /> ঠিকানা
            </label>
            <textarea
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className={field}
              placeholder="বাসা, রোড, এলাকা"
              rows={3}
              maxLength={500}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">এলাকা / শহর</label>
            <input
              type="text"
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
              className={field}
              placeholder="যেমন: মিরপুর"
              maxLength={100}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">জেলা</label>
            <input
              type="text"
              value={form.district}
              onChange={(e) => setForm({ ...form, district: e.target.value })}
              className={field}
              placeholder="যেমন: ঢাকা"
              maxLength={100}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">বিভাগ</label>
            <select
              value={form.division}
              onChange={(e) => setForm({ ...form, division: e.target.value })}
              className={field}
            >
              <option value="">নির্বাচন করুন</option>
              {DIVISIONS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">পোস্টাল কোড</label>
            <input
              type="text"
              value={form.postal_code}
              onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
              className={field}
              placeholder="যেমন: 1216"
              maxLength={10}
            />
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#ff7a2f] via-[#ff4b12] to-[#f32d45] text-white font-bold text-sm shadow-md shadow-orange-500/35 transition hover:brightness-105 disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? "সেভ হচ্ছে..." : "পরিবর্তন সেভ করুন"}
        </button>
      </div>

      <div className="mms-account-card mms-rise bg-white rounded-3xl border border-orange-100 p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-primary" />
          <h2 className="font-display font-bold text-foreground">পাসওয়ার্ড পরিবর্তন</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">নতুন পাসওয়ার্ড</label>
            <input
              type="password"
              value={pw.next}
              onChange={(e) => setPw({ ...pw, next: e.target.value })}
              className={field}
              placeholder="নতুন পাসওয়ার্ড"
              maxLength={100}
              autoComplete="new-password"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">নিশ্চিত করুন</label>
            <input
              type="password"
              value={pw.confirm}
              onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
              className={field}
              placeholder="আবার লিখুন"
              maxLength={100}
              autoComplete="new-password"
            />
          </div>
        </div>
        <button
          onClick={handlePasswordChange}
          disabled={pwSaving || !pw.next}
          className="flex items-center gap-2 px-6 py-3 rounded-full border border-orange-200 bg-white font-bold text-sm text-foreground shadow-sm transition hover:bg-orange-50 hover:text-[#ff4b12] disabled:opacity-50"
        >
          {pwSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
          {pwSaving ? "আপডেট হচ্ছে..." : "পাসওয়ার্ড আপডেট করুন"}
        </button>
      </div>
    </div>
  );
}


function OrdersTab({ userId }: { userId: string }) {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [orderItems, setOrderItems] = useState<Record<string, any[]>>({});

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("orders")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      if (data) setOrders(data);
      setLoading(false);
    })();
  }, [userId]);

  const loadItems = async (orderId: string) => {
    if (orderItems[orderId]) {
      setExpandedOrder(expandedOrder === orderId ? null : orderId);
      return;
    }
    const { data } = await supabase
      .from("order_items")
      .select("*")
      .eq("order_id", orderId);
    if (data) {
      setOrderItems((prev) => ({ ...prev, [orderId]: data }));
    }
    setExpandedOrder(orderId);
  };

  const statusColors: Record<string, string> = {
    pending: "bg-warning/10 text-warning",
    confirmed: "bg-primary/10 text-primary",
    shipped: "bg-info/10 text-info",
    delivered: "bg-success/10 text-success",
    cancelled: "bg-destructive/10 text-destructive",
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="mms-account-card bg-white rounded-3xl border border-orange-100 p-12 text-center">
        <Package className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
        <p className="text-foreground font-medium">No orders yet</p>
        <p className="text-sm text-muted-foreground mt-1">Your order history will appear here</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {orders.map((order) => (
        <div key={order.id} className="mms-account-card bg-white rounded-3xl border border-orange-100 overflow-hidden">
          <button
            onClick={() => loadItems(order.id)}
            className="w-full p-4 flex items-center justify-between hover:bg-muted/30 transition-colors text-left"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
              <div>
                <p className="text-xs text-muted-foreground">Tracking ID</p>
                <p className="font-mono text-sm font-medium text-primary">{order.tracking_id || "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Date</p>
                <p className="text-sm text-foreground">{new Date(order.created_at).toLocaleDateString("en-GB")}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Total</p>
                <p className="text-sm font-bold text-foreground">৳{order.total}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${statusColors[order.order_status] || ""}`}>
                {order.order_status}
              </span>
              <span className="text-muted-foreground text-xs">{expandedOrder === order.id ? "▲" : "▼"}</span>
            </div>
          </button>

          {expandedOrder === order.id && (
            <div className="border-t border-border p-4 bg-muted/20">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm mb-4">
                <div>
                  <p className="text-xs text-muted-foreground">Payment</p>
                  <p className="text-foreground">{order.payment_method}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Payment Status</p>
                  <p className="text-foreground">{order.payment_status}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">City</p>
                  <p className="text-foreground">{order.city}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Address</p>
                  <p className="text-foreground">{order.address}</p>
                </div>
                {order.district && (
                  <div>
                    <p className="text-xs text-muted-foreground">District (জেলা)</p>
                    <p className="text-foreground">{order.district}</p>
                  </div>
                )}
              </div>

              <DeliveryInfo order={order} className="mb-4" />

              {orderItems[order.id] && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2">Items</p>
                  <div className="space-y-2">
                    {orderItems[order.id].map((item: any) => (
                      <div key={item.id} className="flex items-center justify-between text-sm bg-background rounded-lg p-3 border border-border">
                        <div>
                          <p className="font-medium text-foreground">{item.product_name}</p>
                          <p className="text-xs text-muted-foreground">Qty: {item.quantity}</p>
                        </div>
                        <p className="font-medium text-foreground">৳{item.price * item.quantity}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
