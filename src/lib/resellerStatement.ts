import type { ResolvedRange } from "@/lib/resellerDateRange";

/**
 * Reseller programme phase 12: wallet-ledger statements & CSV export.
 *
 * One implementation shared by the reseller dashboard (own statement
 * for the P3-selected period) and the admin reseller centre (per-
 * reseller statement), so both sides print the same numbers from the
 * same rows.
 *
 * Opening/closing balances come from the ledger itself: every row
 * stores balance_after, so the opening balance of a period is the
 * balance_after of the last row BEFORE the period (0 when there is
 * none) and the closing balance is the balance_after of the last row
 * IN the period (the opening balance when the period has no rows).
 * That always agrees with SUM(amount) — the P7 source of truth.
 */

export type LedgerTxn = {
  id: string;
  type: string;
  amount: number | string;
  balance_after: number | string;
  reference_type: string | null;
  note: string | null;
  created_at: string;
};

export const LEDGER_TYPE_LABELS: Record<string, string> = {
  profit_credit: "অর্ডার লাভ",
  profit_reversal: "লাভ ফেরত (রিভার্সাল)",
  admin_credit: "এডমিন ক্রেডিট",
  admin_debit: "এডমিন ডেবিট",
  withdrawal_hold: "উত্তোলন হোল্ড",
  withdrawal_release: "হোল্ড মুক্তি",
  withdrawal_paid: "উত্তোলন পরিশোধ",
  commission_credit: "কমিশন জমা",
  commission_reversal: "কমিশন ফেরত (রিভার্সাল)",
  referral_bonus: "রেফারেল বোনাস",
};

export interface Statement {
  opening: number;
  closing: number;
  totalIn: number;
  totalOut: number;
  /** rows inside the period, oldest first */
  rows: LedgerTxn[];
}

/** txnsAsc must be ordered oldest → newest (created_at ascending). */
export function computeStatement(txnsAsc: LedgerTxn[], range: ResolvedRange): Statement {
  let opening = 0;
  const rows: LedgerTxn[] = [];
  for (const t of txnsAsc) {
    const d = new Date(t.created_at);
    if (range.from && d < range.from) {
      opening = Number(t.balance_after);
      continue;
    }
    if (range.to && d > range.to) break;
    rows.push(t);
  }
  const closing = rows.length > 0 ? Number(rows[rows.length - 1].balance_after) : opening;
  const totalIn = rows.reduce((s, t) => s + Math.max(0, Number(t.amount)), 0);
  const totalOut = rows.reduce((s, t) => s + Math.abs(Math.min(0, Number(t.amount))), 0);
  return { opening, closing, totalIn, totalOut, rows };
}

const fmt = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;

function csvEscape(v: unknown) {
  const s = String(v ?? "");
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function downloadCSV(filename: string, lines: string[]) {
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Ledger statement as CSV (opens in Excel) — same rows as the print view. */
export function statementToCSV(opts: {
  resellerLabel: string;
  periodLabel: string;
  statement: Statement;
}): string[] {
  const { resellerLabel, periodLabel, statement } = opts;
  const lines: string[] = [];
  lines.push("Mega Multi Shop - Reseller Wallet Statement");
  lines.push(`Reseller,${csvEscape(resellerLabel)}`);
  lines.push(`Period,${csvEscape(periodLabel)}`);
  lines.push(`Generated,${new Date().toLocaleString()}`);
  lines.push("");
  lines.push(`Opening Balance (BDT),${Math.round(statement.opening)}`);
  lines.push("");
  lines.push("Date,Type,Note,Amount (BDT),Balance After (BDT)");
  statement.rows.forEach((t) => {
    lines.push(
      [
        csvEscape(new Date(t.created_at).toLocaleString()),
        csvEscape(LEDGER_TYPE_LABELS[t.type] || t.type),
        csvEscape(t.note || ""),
        Math.round(Number(t.amount)),
        Math.round(Number(t.balance_after)),
      ].join(",")
    );
  });
  lines.push("");
  lines.push(`Total In (BDT),${Math.round(statement.totalIn)}`);
  lines.push(`Total Out (BDT),${Math.round(statement.totalOut)}`);
  lines.push(`Closing Balance (BDT),${Math.round(statement.closing)}`);
  return lines;
}

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/**
 * Printable statement — same new-window print pattern as the Step-4
 * invoice (InvoiceButton): the browser print dialog doubles as
 * "Download PDF", and Bengali renders correctly with browser fonts
 * (jsPDF's stock fonts cannot render Bengali, so it is not used here).
 */
export function printLedgerStatement(opts: {
  resellerLabel: string;
  periodLabel: string;
  statement: Statement;
  /** extra summary lines (e.g. admin view: legacy balance breakdown) */
  summaryLines?: { label: string; value: string }[];
}) {
  const { resellerLabel, periodLabel, statement, summaryLines } = opts;
  const rows = statement.rows
    .map(
      (t, i) => `<tr>
        <td>${i + 1}</td>
        <td>${esc(new Date(t.created_at).toLocaleString("en-GB"))}</td>
        <td>${esc(LEDGER_TYPE_LABELS[t.type] || t.type)}${t.note ? `<br><small style="color:#666">${esc(t.note)}</small>` : ""}</td>
        <td style="text-align:right;${Number(t.amount) < 0 ? "color:#c62828" : "color:#2e7d32"}">${Number(t.amount) < 0 ? "−" : "+"}${fmt(Math.abs(Number(t.amount)))}</td>
        <td style="text-align:right">${fmt(Number(t.balance_after))}</td>
      </tr>`
    )
    .join("");
  const summary = (summaryLines || [])
    .map((s) => `<p>${esc(s.label)}: <b>${esc(s.value)}</b></p>`)
    .join("");

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Wallet Statement - ${esc(resellerLabel)}</title>
<style>
  * { box-sizing: border-box; font-family: 'Segoe UI', Arial, sans-serif; }
  body { margin: 0; padding: 32px; color: #1a1a1a; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #ff5722; padding-bottom: 16px; }
  .brand { font-size: 26px; font-weight: 800; color: #ff5722; }
  .brand small { display: block; font-size: 12px; color: #666; font-weight: 400; margin-top: 2px; }
  .inv { text-align: right; font-size: 13px; color: #444; }
  .inv b { font-size: 18px; color: #1a1a1a; letter-spacing: 2px; }
  .cols { display: flex; gap: 24px; margin: 20px 0; font-size: 13px; }
  .cols > div { flex: 1; background: #faf7f5; border: 1px solid #eee; border-radius: 8px; padding: 12px; }
  .cols h4 { margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #ff5722; }
  .cols p { margin: 2px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { background: #ff5722; color: #fff; text-align: left; padding: 8px; }
  td { padding: 8px; border-bottom: 1px solid #eee; }
  tfoot td { font-weight: 600; border-bottom: none; }
  tfoot tr.grand td { font-size: 15px; color: #ff5722; border-top: 2px solid #ff5722; }
  .foot { margin-top: 28px; font-size: 12px; color: #777; text-align: center; border-top: 1px dashed #ddd; padding-top: 12px; }
  @media print { body { padding: 12px; } }
</style></head><body>
  <div class="head">
    <div class="brand">Mega Multi Shop<small>megamultishop.vercel.app</small></div>
    <div class="inv"><b>WALLET STATEMENT</b><br>Reseller: ${esc(resellerLabel)}<br>Period: ${esc(periodLabel)}<br>Generated: ${esc(new Date().toLocaleString("en-GB"))}</div>
  </div>
  <div class="cols">
    <div><h4>Ledger Summary</h4>
      <p>Opening Balance: <b>${fmt(statement.opening)}</b></p>
      <p>Total In: <b>${fmt(statement.totalIn)}</b></p>
      <p>Total Out: <b>${fmt(statement.totalOut)}</b></p>
      <p>Closing Balance: <b>${fmt(statement.closing)}</b></p>
    </div>
    ${summary ? `<div><h4>Balance Breakdown</h4>${summary}</div>` : ""}
  </div>
  <table>
    <thead><tr><th style="width:36px">#</th><th style="width:150px">Date</th><th>Type</th><th style="text-align:right;width:110px">Amount</th><th style="text-align:right;width:110px">Balance</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="5" style="text-align:center;color:#777">এই সময়ে কোনো লেনদেন নেই</td></tr>`}</tbody>
    <tfoot>
      <tr class="grand"><td colspan="4" style="text-align:right">Closing Balance</td><td style="text-align:right">${fmt(statement.closing)}</td></tr>
    </tfoot>
  </table>
  <div class="foot">ওয়ালেট লেজার — প্রতিটি লেনদেন স্থায়ীভাবে সংরক্ষিত। Mega Multi Shop</div>
  <script>window.onload = () => setTimeout(() => window.print(), 250);</script>
</body></html>`;

  const w = window.open("", "_blank", "width=820,height=900");
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
}
