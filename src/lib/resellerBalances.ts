import { supabase } from "@/integrations/supabase/client";

/**
 * Reseller programme phase 11: the ONE available-balance definition,
 * shared by the admin Sales summary and the admin Reseller Centre so
 * admin and reseller always see the same number.
 *
 * It mirrors the DB's own definition (P8 migration header) exactly —
 * which is the definition ResellerDashboard shows the reseller:
 *
 *   earned          = SUM(commission_amount for commissions not reversed
 *                     and not yet wallet-credited — Unit A lifecycle:
 *                     a commission counts exactly once, via this sum
 *                     until its commission_credit lands in the ledger,
 *                     then via the ledger; reversed never counts)
 *                   + SUM(reseller_credits.amount)
 *   ledger          = SUM(reseller_wallet_transactions.amount)
 *                     (read from the reseller_wallet_balances view)
 *   legacyAvailable = earned
 *                   − SUM(withdrawals 'paid',            has_ledger_hold = false)
 *                   − SUM(withdrawals 'pending'/'approved'/'processing', has_ledger_hold = false)
 *   available       = legacyAvailable + ledger
 *
 * Withdrawals WITH a ledger hold are excluded from the two legacy sums:
 * their hold/release/paid rows already account for them inside the
 * ledger, so counting both would deduct every P8 withdrawal twice.
 */
export type ResellerMoney = {
  commission: number;
  credits: number;
  paidLegacy: number;
  pendingLegacy: number;
  ledger: number;
  /** কমিশন ব্যালেন্স — legacy available (commissions + credits − legacy withdrawals) */
  legacyAvailable: number;
  /** মোট ব্যালেন্স — what the reseller can actually withdraw */
  available: number;
};

const emptyMoney = (): ResellerMoney => ({
  commission: 0,
  credits: 0,
  paidLegacy: 0,
  pendingLegacy: 0,
  ledger: 0,
  legacyAvailable: 0,
  available: 0,
});

/** Money breakdown for every reseller that appears in any money table. */
export async function fetchResellerMoney(): Promise<Map<string, ResellerMoney>> {
  const db = supabase as any;
  const [{ data: comms }, { data: creds }, { data: wds }, { data: bals }, { data: commTxns }] = await Promise.all([
    db.from("reseller_commissions").select("id, reseller_id, commission_amount, status"),
    db.from("reseller_credits").select("reseller_id, amount"),
    db.from("reseller_withdrawals").select("reseller_id, amount, status, has_ledger_hold"),
    // P7 view (security_invoker — admins read every reseller's row).
    // May not exist until migration 20261208230000 is applied; then the
    // query errors, data is null, and ledger simply reads 0.
    db.from("reseller_wallet_balances").select("reseller_id, balance"),
    // Unit A: net wallet credit per commission, so an approved commission
    // is not counted both here and in the ledger.
    db.from("reseller_wallet_transactions")
      .select("reference_id, amount")
      .eq("reference_type", "commission")
      .in("type", ["commission_credit", "commission_reversal"]),
  ]);

  const map = new Map<string, ResellerMoney>();
  const get = (id: string) => {
    let m = map.get(id);
    if (!m) {
      m = emptyMoney();
      map.set(id, m);
    }
    return m;
  };

  const commNet = new Map<string, number>();
  (commTxns || []).forEach((t: any) => {
    if (t.reference_id) commNet.set(t.reference_id, (commNet.get(t.reference_id) || 0) + Number(t.amount || 0));
  });
  (comms || []).forEach((c: any) => {
    if (c.status === "reversed") return; // cancelled-order commission: never available
    if ((commNet.get(c.id) || 0) !== 0) return; // already in the ledger — never twice
    get(c.reseller_id).commission += Number(c.commission_amount || 0);
  });
  (creds || []).forEach((c: any) => { get(c.reseller_id).credits += Number(c.amount || 0); });
  (wds || []).forEach((w: any) => {
    if (w.has_ledger_hold) return; // accounted inside the ledger — never twice
    const m = get(w.reseller_id);
    if (w.status === "paid") m.paidLegacy += Number(w.amount || 0);
    if (w.status === "pending" || w.status === "approved" || w.status === "processing") m.pendingLegacy += Number(w.amount || 0);
  });
  (bals || []).forEach((b: any) => { get(b.reseller_id).ledger = Number(b.balance || 0); });

  map.forEach((m) => {
    m.legacyAvailable = m.commission + m.credits - m.paidLegacy - m.pendingLegacy;
    m.available = m.legacyAvailable + m.ledger;
  });
  return map;
}
