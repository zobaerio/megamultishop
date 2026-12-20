import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Trophy, Crown, MousePointerClick, Loader2, Info, Gift } from "lucide-react";
import { SectionCard, StatCard, StatusPill, fmtTk, fmtNum, CHIPS } from "./resellerUi";

/**
 * Unit C — Leaderboard + referral analytics.
 * Tier ladder comes from reseller_tiers (Bronze→Diamond). Top resellers
 * are computed via reseller_lifetime_sales per known shop — that RPC is
 * SECURITY INVOKER, so orders RLS may hide other resellers' sales; when
 * that happens we show the reseller's own sales/rank basis + the ladder
 * with an honest note instead of inventing a ranking.
 */
const db = supabase as any;

type Row = { user_id: string; shop_name: string; username: string | null; sales: number };

export default function Leaderboard({
  userId, clicks, ordersCount,
}: { userId: string; clicks: any[]; ordersCount: number }) {
  const [tiers, setTiers] = useState<any[]>([]);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [ownSales, setOwnSales] = useState<number | null>(null);
  const [productNames, setProductNames] = useState<Map<string, string>>(new Map());
  const [bonus, setBonus] = useState<{ total: number; count: number } | null>(null);

  useEffect(() => {
    (async () => {
      const [{ data: tierRows }, { data: shops }, own] = await Promise.all([
        db.from("reseller_tiers").select("name, name_bn, min_total_sales, perks, sort_order")
          .eq("is_active", true).order("sort_order", { ascending: true }),
        db.from("reseller_shops").select("user_id, shop_name, username").limit(30),
        db.rpc("reseller_lifetime_sales", { p_user_id: userId }),
      ]);
      const { data: bonusRows } = await db.from("reseller_wallet_transactions")
        .select("amount").eq("reseller_id", userId).eq("type", "referral_bonus");
      setBonus({ total: (bonusRows || []).reduce((s: number, r: any) => s + Number(r.amount || 0), 0), count: (bonusRows || []).length });
      setTiers(tierRows || []);
      setOwnSales(Number(own?.data || 0));
      const list: Row[] = await Promise.all(
        (shops || []).map(async (s: any) => {
          if (s.user_id === userId) return { ...s, sales: Number(own?.data || 0) };
          const { data } = await db.rpc("reseller_lifetime_sales", { p_user_id: s.user_id });
          return { ...s, sales: Number(data || 0) };
        }),
      );
      setRows(list.sort((a, b) => b.sales - a.sales));
    })();
  }, [userId]);

  // Click analytics: by source + top clicked products (own clicks only, RLS).
  const bySource = useMemo(() => {
    const m = new Map<string, number>();
    clicks.forEach((c) => m.set(c.source || "link", (m.get(c.source || "link") || 0) + 1));
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [clicks]);

  const byProduct = useMemo(() => {
    const m = new Map<string, number>();
    clicks.forEach((c) => { if (c.product_id) m.set(c.product_id, (m.get(c.product_id) || 0) + 1); });
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [clicks]);

  useEffect(() => {
    const ids = byProduct.map(([id]) => id);
    if (!ids.length) return;
    (async () => {
      const { data } = await db.from("products").select("id, name").in("id", ids);
      setProductNames(new Map((data || []).map((p: any) => [p.id, p.name])));
    })();
  }, [byProduct]);

  const othersVisible = (rows || []).some((r) => r.user_id !== userId && r.sales > 0);
  const ownRank = rows && othersVisible ? rows.findIndex((r) => r.user_id === userId) + 1 : null;
  const conversion = clicks.length > 0 ? ((ordersCount / clicks.length) * 100).toFixed(1) : null;
  const currentTier = [...tiers].reverse().find((t) => (ownSales || 0) >= Number(t.min_total_sales));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard icon={Crown} chip={CHIPS[1]} label="আমার টিয়ার"
          value={currentTier ? `${currentTier.name_bn || currentTier.name}` : "—"}
          sub={currentTier ? currentTier.name : undefined} />
        <StatCard icon={Trophy} chip={CHIPS[0]} label="আমার মোট বিক্রি" value={ownSales === null ? "…" : fmtTk(ownSales)} sub="বাতিল/রিটার্ন বাদে" />
        <StatCard icon={Trophy} chip={CHIPS[2]} label="আমার র‍্যাংক"
          value={ownRank ? `#${ownRank}` : "—"}
          sub={ownRank ? `${rows?.length} জন রিসেলারের মধ্যে` : "অন্যদের বিক্রি গোপনীয়"} />
        <StatCard icon={Gift} chip={CHIPS[2]} label="রেফারেল জয়েন বোনাস"
          value={bonus === null ? "…" : fmtTk(bonus.total)}
          sub={bonus ? `${fmtNum(bonus.count)} জন বন্ধু জয়েন করেছেন` : undefined} />
        <StatCard icon={MousePointerClick} chip={CHIPS[3]} label="ক্লিক → অর্ডার রূপান্তর"
          value={conversion !== null ? `${conversion}%` : "—"}
          sub={`${fmtNum(clicks.length)} ক্লিক • ${fmtNum(ordersCount)} অর্ডার`} />
      </div>

      <SectionCard icon={Trophy} chip={CHIPS[1]} title="সেরা রিসেলার (Leaderboard)" sub="মোট বিক্রি অনুযায়ী">
        {rows === null ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>
        ) : othersVisible ? (
          <div className="space-y-2">
            {rows.slice(0, 10).map((r, i) => (
              <div key={r.user_id}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${r.user_id === userId ? "bg-gradient-to-r from-orange-100 to-rose-100 ring-1 ring-orange-200" : "bg-orange-50/60"}`}>
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                  i === 0 ? "bg-amber-500" : i === 1 ? "bg-zinc-400" : i === 2 ? "bg-amber-700" : "bg-orange-300"}`}>{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {r.shop_name}{r.user_id === userId && <span className="ml-1 text-xs text-orange-600">(আপনি)</span>}
                  </p>
                  {r.username && <p className="truncate text-xs text-muted-foreground">@{r.username}</p>}
                </div>
                <span className="shrink-0 text-sm font-bold text-emerald-600">{fmtTk(r.sales)}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl bg-orange-50/70 p-4 text-sm text-muted-foreground">
            <p className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
              <span>
                গোপনীয়তার কারণে অন্য রিসেলারদের বিক্রির পরিমাণ এখানে দেখা যাচ্ছে না, তাই সাজানো র‍্যাংকিং দেখানো হচ্ছে না।
                আপনার মোট বিক্রি <b className="text-foreground">{ownSales === null ? "…" : fmtTk(ownSales)}</b>
                {currentTier && <> — বর্তমান টিয়ার <b className="text-foreground">{currentTier.name_bn || currentTier.name} ({currentTier.name})</b></>}।
                বিক্রি বাড়িয়ে পরের টিয়ারে উঠুন!
              </span>
            </p>
          </div>
        )}
      </SectionCard>

      <SectionCard icon={Crown} chip={CHIPS[2]} title="টিয়ার ধাপ (Bronze → Diamond)" sub="মোট বিক্রি অনুযায়ী টিয়ার নির্ধারিত হয়">
        {tiers.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">টিয়ার তথ্য পাওয়া যায়নি</p>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {tiers.map((t) => {
              const active = currentTier?.name === t.name;
              const reached = (ownSales || 0) >= Number(t.min_total_sales);
              return (
                <div key={t.name} className={`rounded-2xl border p-3 ${active ? "border-orange-300 bg-gradient-to-b from-orange-50 to-rose-50 ring-1 ring-orange-200" : "border-orange-100 bg-white"}`}>
                  <p className="font-display text-sm font-bold text-foreground">{t.name_bn || t.name}</p>
                  <p className="text-xs text-muted-foreground">{t.name}</p>
                  <p className="mt-1.5 text-sm font-semibold text-orange-600">{fmtTk(Number(t.min_total_sales))}+</p>
                  {t.perks && <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{t.perks}</p>}
                  <div className="mt-2">
                    {active
                      ? <StatusPill tone="amber">আপনার টিয়ার</StatusPill>
                      : reached
                        ? <StatusPill tone="green">অর্জিত</StatusPill>
                        : <StatusPill tone="gray">বাকি {fmtTk(Number(t.min_total_sales) - (ownSales || 0))}</StatusPill>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      <SectionCard icon={MousePointerClick} chip={CHIPS[3]} title="রেফারেল অ্যানালিটিক্স"
        sub="আপনার লিংকে ক্লিক কোথা থেকে আসছে">
        {clicks.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            এখনো কোনো ক্লিক রেকর্ড হয়নি — আপনার রেফারেল লিংক শেয়ার করুন, ক্লিক এলে এখানে দেখা যাবে।
          </p>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <h3 className="mb-2 text-sm font-bold text-foreground">উৎস অনুযায়ী ক্লিক</h3>
              <div className="space-y-1.5">
                {bySource.map(([src, n]) => (
                  <div key={src} className="flex items-center gap-2 text-sm">
                    <span className="w-24 shrink-0 truncate text-muted-foreground">{src}</span>
                    <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-orange-100">
                      <div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-rose-500"
                        style={{ width: `${Math.round((n / clicks.length) * 100)}%` }} />
                    </div>
                    <span className="w-10 shrink-0 text-right font-semibold text-foreground">{fmtNum(n)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-bold text-foreground">সবচেয়ে বেশি ক্লিক পাওয়া পণ্য</h3>
              {byProduct.length === 0 ? (
                <p className="text-sm text-muted-foreground">পণ্যের লিংকে এখনো ক্লিক আসেনি</p>
              ) : (
                <div className="space-y-1.5">
                  {byProduct.map(([id, n]) => (
                    <div key={id} className="flex items-center justify-between gap-2 rounded-xl bg-orange-50/60 px-3 py-2 text-sm">
                      <span className="min-w-0 truncate text-foreground">{productNames.get(id) || "পণ্য"}</span>
                      <span className="shrink-0 font-semibold text-orange-600">{fmtNum(n)} ক্লিক</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
