import { Wallet, ArrowDownCircle, ArrowUpCircle, History } from "lucide-react";

/**
 * Reseller programme phase 7: wallet ledger view.
 *
 * Presentational — ResellerDashboard fetches reseller_wallet_transactions
 * once and passes the rows in, so the balance on the wallet cards above
 * and this history can never disagree. The ledger is append-only (see
 * migration 20261208230000): delivered reseller orders post a
 * profit_credit, cancelled/returned/refunded ones post a matching
 * profit_reversal, and admin / withdrawal entries arrive with phases
 * 8 and 11. If the table does not exist yet (migration not applied) the
 * dashboard's fetch yields no rows and this section simply shows the
 * empty state — nothing crashes.
 */

export type WalletTxn = {
  id: string;
  type: string;
  amount: number | string;
  balance_after: number | string;
  reference_type: string | null;
  note: string | null;
  created_at: string;
};

const TYPE_LABELS: Record<string, string> = {
  profit_credit: "অর্ডার লাভ",
  profit_reversal: "লাভ ফেরত (রিভার্সাল)",
  admin_credit: "এডমিন ক্রেডিট",
  admin_debit: "এডমিন ডেবিট",
  withdrawal_hold: "উত্তোলন হোল্ড",
  withdrawal_release: "হোল্ড মুক্তি",
  withdrawal_paid: "উত্তোলন পরিশোধ",
  referral_bonus: "রেফারেল বোনাস",
  commission_credit: "কমিশন জমা",
  commission_reversal: "কমিশন ফেরত (রিভার্সাল)",
};

const fmt = (n: number) => `৳${Math.round(Math.abs(n)).toLocaleString()}`;

export default function WalletLedger({ txns, balance }: { txns: WalletTxn[]; balance: number }) {
  return (
    <div className="bg-card rounded-xl border border-border p-4 md:p-6">
      <div className="flex items-start justify-between gap-3 mb-1">
        <h2 className="font-display font-bold text-foreground text-lg flex items-center gap-2 min-w-0">
          <Wallet className="w-5 h-5 text-primary flex-shrink-0" />
          <span className="truncate">ওয়ালেট লেজার</span>
        </h2>
        <div className="text-right flex-shrink-0">
          <p className={`text-xl md:text-2xl font-bold ${balance < 0 ? "text-destructive" : "text-success"}`}>
            ৳{Math.round(balance).toLocaleString()}
          </p>
          <p className="text-xs text-muted-foreground">লেজার ব্যালেন্স</p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        আপনার দেওয়া অর্ডার ডেলিভারি হলেই লাভ এখানে জমা হয়। অর্ডার বাতিল/রিটার্ন/রিফান্ড হলে সেই লাভ রিভার্সাল হিসেবে কেটে নেওয়া হয় — প্রতিটি লেনদেনের হিসাব এখানে স্থায়ীভাবে থাকে।
      </p>

      {txns.length === 0 ? (
        <div className="text-center py-6 text-muted-foreground">
          <History className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p className="text-sm">এখনো কোনো লেনদেন নেই</p>
          <p className="text-xs mt-1">প্রথম অর্ডারটি ডেলিভারি হলেই লাভের এন্ট্রি এখানে দেখা যাবে।</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {txns.map((t) => {
            const amount = Number(t.amount);
            const positive = amount >= 0;
            return (
              <div key={t.id} className="flex items-center gap-3 py-3">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${
                    positive ? "bg-success/10" : "bg-destructive/10"
                  }`}
                >
                  {positive ? (
                    <ArrowDownCircle className="w-5 h-5 text-success" />
                  ) : (
                    <ArrowUpCircle className="w-5 h-5 text-destructive" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">
                    {TYPE_LABELS[t.type] || t.type}
                  </p>
                  {t.note && <p className="text-xs text-muted-foreground truncate">{t.note}</p>}
                  <p className="text-xs text-muted-foreground">
                    {new Date(t.created_at).toLocaleString("bn-BD")}
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className={`text-sm font-bold ${positive ? "text-success" : "text-destructive"}`}>
                    {positive ? "+" : "−"}{fmt(amount)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    ব্যালেন্স: ৳{Math.round(Number(t.balance_after)).toLocaleString()}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
