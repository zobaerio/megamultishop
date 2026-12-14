import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** Shared SaaS polish primitives for the reseller dashboard (Unit C).
 * Orange→rose gradient icon chips + soft cards, mirroring the admin
 * polish. All layout is min-w-0 / wrap friendly so nothing overflows
 * at 360px. */

export const fmtTk = (n: number) => `৳${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
export const fmtNum = (n: number) => (Number(n) || 0).toLocaleString("en-IN");
export const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("bn-BD", { day: "numeric", month: "short", year: "numeric" }) : "—";

export const CHIPS = [
  "from-orange-500 to-rose-500",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-red-600",
  "from-orange-400 to-pink-500",
  "from-red-500 to-orange-500",
  "from-amber-400 to-rose-500",
] as const;

export function IconChip({ icon: Icon, chip = CHIPS[0], size = "md" }: { icon: LucideIcon; chip?: string; size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-8 w-8 rounded-xl" : "h-10 w-10 rounded-2xl";
  const ic = size === "sm" ? "h-4 w-4" : "h-5 w-5";
  return (
    <span className={`flex ${box} shrink-0 items-center justify-center bg-gradient-to-br ${chip} text-white shadow-md shadow-orange-900/20 ring-1 ring-white/40`}>
      <Icon className={ic} />
    </span>
  );
}

export function StatCard({
  icon, chip, label, value, sub,
}: { icon: LucideIcon; chip?: string; label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-orange-100 bg-white p-4 shadow-sm shadow-orange-900/5">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-xs font-medium text-muted-foreground">{label}</p>
        <IconChip icon={icon} chip={chip} size="sm" />
      </div>
      <p className="mt-1 truncate text-xl font-bold text-foreground sm:text-2xl">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function SectionCard({
  icon, chip, title, sub, action, children, className = "",
}: {
  icon?: LucideIcon; chip?: string; title: string; sub?: string;
  action?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`min-w-0 max-w-full rounded-2xl border border-orange-100 bg-white p-4 shadow-sm shadow-orange-900/5 sm:p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          {icon && <IconChip icon={icon} chip={chip} />}
          <div className="min-w-0">
            <h2 className="truncate font-display text-base font-bold text-foreground sm:text-lg">{title}</h2>
            {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function StatusPill({ tone, children }: { tone: "green" | "amber" | "red" | "blue" | "gray"; children: ReactNode }) {
  const tones: Record<string, string> = {
    green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    amber: "bg-amber-50 text-amber-700 ring-amber-200",
    red: "bg-rose-50 text-rose-700 ring-rose-200",
    blue: "bg-sky-50 text-sky-700 ring-sky-200",
    gray: "bg-zinc-100 text-zinc-600 ring-zinc-200",
  };
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${tones[tone]}`}>
      {children}
    </span>
  );
}

export const commissionTone = (s: string): "green" | "amber" | "red" | "gray" =>
  s === "approved" ? "green" : s === "pending" ? "amber" : s === "reversed" ? "red" : "gray";

export const withdrawalTone = (s: string): "green" | "amber" | "red" | "blue" | "gray" =>
  s === "paid" ? "green" : s === "processing" || s === "approved" ? "blue" : s === "pending" ? "amber" : s === "rejected" ? "red" : "gray";

export const inputCls =
  "w-full min-w-0 rounded-xl border border-orange-200 bg-white px-3 py-2.5 text-sm text-foreground outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100";
export const labelCls = "mb-1 block text-xs font-semibold text-foreground";
export const primaryBtnCls =
  "inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-orange-500/25 transition hover:opacity-95 disabled:opacity-50";
export const ghostBtnCls =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-orange-200 bg-white px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-orange-50 disabled:opacity-50";
