import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Store, Package, Wallet, ExternalLink, PlusCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";
import { fetchResellerMoney } from "@/lib/resellerBalances";
import { approveDueCommissions } from "@/lib/resellerProgram";

const tk = (n: number) => `৳${Math.round(n).toLocaleString("en-IN")}`;

export default function DashboardReseller({ userId }: { userId: string }) {
  const { isReseller, profile } = useAuth() as any;

  const { data, isLoading } = useQuery({
    queryKey: ["dash-reseller", userId],
    enabled: !!isReseller,
    queryFn: async () => {
      await approveDueCommissions();
      const [p, c, w, money] = await Promise.all([
        supabase.from("products").select("id,name,slug,price,stock,images").eq("reseller_id", userId).order("created_at", { ascending: false }),
        (supabase as any).from("reseller_commissions").select("id,order_id,commission_amount,created_at,status").eq("reseller_id", userId).order("created_at", { ascending: false }),
        supabase.from("reseller_withdrawals").select("amount,status").eq("reseller_id", userId),
        // ONE balance definition (resellerBalances.ts): commission counts
        // exactly once, reversed never counts.
        fetchResellerMoney(),
      ]);
      return { products: p.data || [], commissions: c.data || [], withdrawals: w.data || [], available: money.get(userId)?.available ?? 0 };
    },
  });

  if (!isReseller) {
    return (
      <div className="bg-card border border-border rounded-xl p-6 text-center">
        <Store className="w-10 h-10 mx-auto text-primary mb-2" />
        <h2 className="font-display font-bold text-lg mb-1">রিসেলার হয়ে আয় করুন</h2>
        <p className="text-sm text-muted-foreground mb-4">নিজের পণ্য যোগ করুন, বিক্রি করুন আর কমিশন পান।</p>
        <Link to="/become-reseller" className="inline-block px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">রিসেলার রেজিস্ট্রেশন</Link>
      </div>
    );
  }

  if (isLoading || !data) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  const earned = data.commissions
    .filter((c: any) => c.status !== "reversed")
    .reduce((s: number, c: any) => s + Number(c.commission_amount), 0);
  const shop = profile?.shop_name;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Link to="/reseller" className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium"><PlusCircle className="w-4 h-4" /> রিসেলার ড্যাশবোর্ড খুলুন</Link>
        {shop && <Link to={`/shop/${encodeURIComponent(shop)}`} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-card text-sm font-medium"><ExternalLink className="w-4 h-4" /> আমার দোকান দেখুন</Link>}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { l: "আমার প্রোডাক্ট", v: String(data.products.length), i: Package },
          { l: "মোট অর্ডার", v: String(data.commissions.length), i: Store },
          { l: "মোট কমিশন", v: tk(earned), i: Wallet },
          { l: "তোলা যাবে", v: tk(Math.max(0, data.available)), i: Wallet },
        ].map((s) => (
          <div key={s.l} className="bg-card border border-border rounded-xl p-3">
            <s.i className="w-4 h-4 text-primary mb-1" />
            <p className="text-xs text-muted-foreground">{s.l}</p>
            <p className="font-bold text-lg">{s.v}</p>
          </div>
        ))}
      </div>

      <div className="bg-card border border-border rounded-xl p-4">
        <h3 className="font-bold mb-3">আমার অর্ডার ও কমিশন</h3>
        {data.commissions.length === 0 ? <p className="text-sm text-muted-foreground">এখনো কোনো অর্ডার নেই।</p> : (
          <div className="divide-y divide-border">
            {data.commissions.map((c) => (
              <div key={c.id} className="flex justify-between py-2 text-sm">
                <span>MMS-{(c.order_id || "").slice(0, 8).toUpperCase()} <span className="text-muted-foreground text-xs ml-2">{new Date(c.created_at).toLocaleDateString("en-GB")}</span></span>
                <span className="font-semibold text-primary">+{tk(Number(c.commission_amount))}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-card border border-border rounded-xl p-4">
        <h3 className="font-bold mb-3">আমার প্রোডাক্ট</h3>
        {data.products.length === 0 ? <p className="text-sm text-muted-foreground">এখনো কোনো প্রোডাক্ট যোগ করেননি।</p> : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {data.products.map((p: any) => (
              <Link key={p.id} to={`/product/${p.slug}`} className="border border-border rounded-lg overflow-hidden hover:border-primary">
                {p.images?.[0] ? <img src={p.images[0]} alt={p.name} className="w-full aspect-square object-cover" /> : <div className="aspect-square bg-muted" />}
                <div className="p-2"><p className="text-xs line-clamp-2">{p.name}</p><p className="text-sm font-bold text-primary">{tk(Number(p.price))}</p><p className="text-[10px] text-muted-foreground">স্টক: {p.stock}</p></div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
