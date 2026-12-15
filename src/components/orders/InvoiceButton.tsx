import { useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ORDER_STATUS_LABELS } from "@/lib/orderStatus";
import { formatEtaEn } from "@/lib/delivery";

type OrderLike = {
  id: string;
  tracking_id?: string | null;
  full_name: string;
  phone: string;
  address: string;
  city?: string | null;
  subtotal: number;
  delivery_charge: number;
  discount?: number | null;
  total: number;
  payment_method: string;
  payment_status: string;
  order_status: string;
  created_at: string;
  admin_note?: string | null;
  customer_notes?: string | null;
  // Step 12 (optional — absent on legacy orders / pre-migration)
  district?: string | null;
  courier_name?: string | null;
  courier_tracking_number?: string | null;
  estimated_delivery_from?: string | null;
  estimated_delivery_to?: string | null;
  delivery_zone?: string | null;
  courier_charge_advance?: boolean | null;
};

type ItemLike = {
  product_name: string;
  quantity: number;
  price: number;
  size?: string | null;
  selected_size?: string | null;
  selected_image?: string | null;
};

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const fmt = (n: number) => `৳${Number(n || 0).toLocaleString("en-IN")}`;

/**
 * Printable invoice (roadmap step 4). Opens a clean print window with the
 * invoice; the browser's print dialog doubles as "Download PDF".
 * Pass `items` if already loaded, otherwise they are fetched on click.
 */
export default function InvoiceButton({
  order,
  items,
  className,
  label = "Invoice",
}: {
  order: OrderLike;
  items?: ItemLike[];
  className?: string;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);

  const open = async () => {
    setBusy(true);
    let rows = items;
    if (!rows) {
      const { data } = await supabase
        .from("order_items")
        .select("product_name, quantity, price, selected_size, selected_image")
        .eq("order_id", order.id);
      rows = (data as unknown as ItemLike[]) || [];
    }
    setBusy(false);

    const date = new Date(order.created_at).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    const itemRows = rows
      .map(
        (it, i) => `<tr>
          <td>${i + 1}</td>
          <td>${it.selected_image ? `<img src="${esc(it.selected_image)}" alt="" style="width:40px;height:40px;object-fit:cover;border-radius:6px;border:1px solid #eee">` : ""}</td>
          <td>${esc(it.product_name)}${(it.size || it.selected_size) ? ` <span style="color:#666">(Size: ${esc(it.size || it.selected_size)})</span>` : ""}</td>
          <td style="text-align:center">${it.quantity}</td>
          <td style="text-align:right">${fmt(it.price)}</td>
          <td style="text-align:right">${fmt(it.price * it.quantity)}</td>
        </tr>`
      )
      .join("");
    const discountRow =
      order.discount && order.discount > 0
        ? `<tr><td colspan="5" style="text-align:right">Discount</td><td style="text-align:right">−${fmt(order.discount)}</td></tr>`
        : "";

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(order.tracking_id || order.id.slice(0, 8))}</title>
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
    <div class="brand">Mega Multi Shop<small>megamultishop.vercel.app • সারাদেশে ক্যাশ অন ডেলিভারি</small></div>
    <div class="inv"><b>INVOICE</b><br>Order: ${esc(order.tracking_id || order.id.slice(0, 8).toUpperCase())}<br>Date: ${date}<br>Status: ${esc(ORDER_STATUS_LABELS[order.order_status] || order.order_status)}</div>
  </div>
  <div class="cols">
    <div><h4>Billed To</h4><p><b>${esc(order.full_name)}</b></p><p>${esc(order.phone)}</p><p>${esc(order.address)}${order.district ? `, ${esc(order.district)}` : ""}${order.city ? `, ${esc(order.city === "dhaka" ? "Dhaka" : "Outside Dhaka")}` : ""}</p></div>
    <div><h4>Payment</h4><p>Method: ${esc(order.payment_method.toUpperCase())}</p><p>Status: ${esc(order.payment_status)}</p>${order.courier_name || order.courier_tracking_number ? `<p>Courier: ${esc(order.courier_name || "—")}${order.courier_tracking_number ? ` • Tracking: ${esc(order.courier_tracking_number)}` : ""}</p>` : ""}${formatEtaEn(order) ? `<p>আনুমানিক ডেলিভারি (Estimated Delivery): ${esc(formatEtaEn(order))}</p>` : ""}${order.customer_notes ? `<p>Customer Note: ${esc(order.customer_notes)}</p>` : ""}${order.admin_note ? `<p>Note: ${esc(order.admin_note)}</p>` : ""}</div>
  </div>
  <table>
    <thead><tr><th style="width:36px">#</th><th style="width:52px">ছবি</th><th>Product</th><th style="text-align:center;width:60px">Qty</th><th style="text-align:right;width:90px">Price</th><th style="text-align:right;width:100px">Amount</th></tr></thead>
    <tbody>${itemRows}</tbody>
    <tfoot>
      <tr><td colspan="5" style="text-align:right">Subtotal</td><td style="text-align:right">${fmt(order.subtotal)}</td></tr>
      ${discountRow}
      <tr><td colspan="5" style="text-align:right">Courier Charge${order.delivery_zone ? ` (${esc(order.delivery_zone)})` : ""}</td><td style="text-align:right">${fmt(order.delivery_charge)}</td></tr>
      <tr class="grand"><td colspan="5" style="text-align:right">Total</td><td style="text-align:right">${fmt(order.total)}</td></tr>
      ${order.courier_charge_advance ? `<tr><td colspan="5" style="text-align:right;color:#db2777"><b>কুরিয়ার চার্জ অগ্রিম নেওয়া — কাস্টমারের কাছ থেকে কালেক্ট (Collect from Customer)</b></td><td style="text-align:right;color:#db2777"><b>${fmt(Math.max(0, Number(order.total) - Number(order.delivery_charge)))}</b></td></tr>` : ""}
    </tfoot>
  </table>
  <div class="foot">ধন্যবাদ! Mega Multi Shop থেকে কেনাকাটার জন্য কৃতজ্ঞ। • ৭ দিনের সহজ রিটার্ন পলিসি প্রযোজ্য।</div>
  <script>window.onload = () => setTimeout(() => window.print(), 250);</script>
</body></html>`;

    const w = window.open("", "_blank", "width=820,height=900");
    if (!w) return;
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  return (
    <button
      type="button"
      onClick={open}
      disabled={busy}
      className={
        className ||
        "inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-bold text-foreground shadow-card transition-all hover:border-primary hover:text-primary disabled:opacity-60"
      }
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
      {label}
    </button>
  );
}
