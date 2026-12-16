import { Suspense, useState } from "react";
import { lazyWithRetry as lazy } from "@/lib/lazyWithRetry";
import { FileDown, FileText, Loader2, Link2 } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
const ShareLinkDialog = lazy(() => import("@/components/share/ShareLinkDialog"));

interface Stats {
  totalOrders: number;
  totalItemsSold: number;
  totalSalesAmount: number;
  totalCommission: number;
  availableBalance: number;
}
interface TopProduct {
  product_name: string;
  total_quantity: number;
  total_sales: number;
}
interface SalesDetail {
  order_id: string;
  order_date: string;
  product_name: string;
  quantity: number;
  price: number;
  total: number;
}
interface Props {
  stats: Stats;
  topProducts: TopProduct[];
  salesDetails: SalesDetail[];
  /** P3: the selected date range, printed on the exported report */
  rangeLabel?: string;
}

function csvEscape(v: any) {
  const s = String(v ?? "");
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ExportReport({ stats, topProducts, salesDetails, rangeLabel }: Props) {
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [aiSummary, setAiSummary] = useState<string>("");
  const [shareBlob, setShareBlob] = useState<{ blob: Blob; filename: string; mimeType: string } | null>(null);
  const [buildingShare, setBuildingShare] = useState(false);

  const fetchAISummary = async (): Promise<string> => {
    if (aiSummary) return aiSummary;
    try {
      const { data, error } = await supabase.functions.invoke("reseller-ai-summary", {
        body: { stats, topProducts, recentSales: salesDetails.slice(0, 10) },
      });
      if (error) throw error;
      const s = (data as any)?.summary || "";
      setAiSummary(s);
      return s;
    } catch {
      return "";
    }
  };

  const exportCSV = async () => {
    toast.loading("AI সারাংশ সহ CSV তৈরি হচ্ছে...", { id: "csv" });
    const summary = await fetchAISummary();
    const lines: string[] = [];
    lines.push("Mega Multi Shop - Reseller Performance Report");
    lines.push(`Generated,${new Date().toLocaleString()}`);
    if (rangeLabel) lines.push(`Period,${rangeLabel}`);
    lines.push("");
    lines.push("Summary");
    lines.push(`Total Orders,${stats.totalOrders}`);
    lines.push(`Total Items Sold,${stats.totalItemsSold}`);
    lines.push(`Total Sales (BDT),${stats.totalSalesAmount}`);
    lines.push(`Total Commission (BDT),${stats.totalCommission}`);
    lines.push(`Available Balance (BDT),${stats.availableBalance}`);
    lines.push("");
    lines.push("AI Summary");
    lines.push(csvEscape(summary || "N/A"));
    lines.push("");
    lines.push("Top Products");
    lines.push("Product,Quantity,Sales(BDT)");
    topProducts.forEach((p) =>
      lines.push(`${csvEscape(p.product_name)},${p.total_quantity},${p.total_sales}`)
    );
    lines.push("");
    lines.push("Sales Details");
    lines.push("Date,Order ID,Product,Quantity,Price,Total");
    salesDetails.forEach((s) =>
      lines.push(
        `${csvEscape(s.order_date)},${csvEscape(s.order_id)},${csvEscape(s.product_name)},${s.quantity},${s.price},${s.total}`
      )
    );
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    downloadBlob(blob, `reseller-report-${Date.now()}.csv`);
    toast.success("CSV ডাউনলোড হয়েছে", { id: "csv" });
  };

  const exportPDF = async () => {
    setLoadingPdf(true);
    toast.loading("PDF তৈরি হচ্ছে...", { id: "pdf" });
    try {
      const summary = await fetchAISummary();
      const doc = new jsPDF();
      doc.setFontSize(16);
      doc.text("Mega Multi Shop - Reseller Performance", 14, 16);
      doc.setFontSize(10);
      doc.setTextColor(120);
      doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 22);
      if (rangeLabel) doc.text(`Period: ${rangeLabel}`, 14, 27);
      doc.setTextColor(0);

      autoTable(doc, {
        startY: rangeLabel ? 33 : 28,
        head: [["Metric", "Value"]],
        body: [
          ["Total Orders", String(stats.totalOrders)],
          ["Total Items Sold", String(stats.totalItemsSold)],
          ["Total Sales (BDT)", stats.totalSalesAmount.toLocaleString()],
          ["Total Commission (BDT)", stats.totalCommission.toLocaleString()],
          ["Available Balance (BDT)", stats.availableBalance.toLocaleString()],
        ],
        theme: "grid",
        headStyles: { fillColor: [234, 88, 12] },
      });

      let y = (doc as any).lastAutoTable.finalY + 8;
      doc.setFontSize(12);
      doc.text("AI Summary", 14, y);
      y += 4;
      doc.setFontSize(9);
      const splitSummary = doc.splitTextToSize(
        summary || "AI summary unavailable.",
        180
      );
      doc.text(splitSummary, 14, y + 4);
      y = y + 4 + splitSummary.length * 4 + 6;

      autoTable(doc, {
        startY: y,
        head: [["#", "Product", "Qty", "Sales (BDT)"]],
        body: topProducts.map((p, i) => [
          i + 1,
          p.product_name,
          p.total_quantity,
          p.total_sales.toLocaleString(),
        ]),
        theme: "striped",
        headStyles: { fillColor: [234, 88, 12] },
        didDrawPage: () => {
          doc.setFontSize(10);
          doc.text("Top Products", 14, (doc as any).lastAutoTable?.startY - 2 || y - 2);
        },
      });

      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 8,
        head: [["Date", "Product", "Qty", "Price", "Total"]],
        body: salesDetails.map((s) => [
          s.order_date ? new Date(s.order_date).toLocaleDateString() : "-",
          s.product_name,
          s.quantity,
          s.price.toLocaleString(),
          s.total.toLocaleString(),
        ]),
        theme: "striped",
        headStyles: { fillColor: [234, 88, 12] },
        styles: { fontSize: 8 },
      });

      doc.save(`reseller-report-${Date.now()}.pdf`);
      toast.success("PDF ডাউনলোড হয়েছে", { id: "pdf" });
    } catch (e: any) {
      toast.error(e?.message || "PDF তৈরি ব্যর্থ", { id: "pdf" });
    } finally {
      setLoadingPdf(false);
    }
  };

  const shareReport = async () => {
    const summary = await fetchAISummary();
    const text = `📊 Mega Multi Shop - আমার রিসেলার পারফরম্যান্স${rangeLabel ? ` (${rangeLabel})` : ""}\n\n• মোট অর্ডার: ${stats.totalOrders}\n• মোট বিক্রি: ৳${stats.totalSalesAmount.toLocaleString()}\n• কমিশন: ৳${stats.totalCommission.toLocaleString()}\n\n${summary ? "🤖 AI: " + summary : ""}`;
    if ((navigator as any).share) {
      try { await (navigator as any).share({ title: "Reseller Report", text }); } catch {}
    } else {
      await navigator.clipboard.writeText(text);
      toast.success("রিপোর্ট কপি হয়েছে");
    }
  };

  const buildShareLink = async () => {
    setBuildingShare(true);
    try {
      const summary = await fetchAISummary();
      const doc = new jsPDF();
      doc.setFontSize(16);
      doc.text("Mega Multi Shop - Reseller Report", 14, 16);
      autoTable(doc, {
        startY: 24,
        head: [["Metric", "Value"]],
        body: [
          ["Total Orders", String(stats.totalOrders)],
          ["Total Sales (BDT)", stats.totalSalesAmount.toLocaleString()],
          ["Total Commission (BDT)", stats.totalCommission.toLocaleString()],
          ["Available Balance (BDT)", stats.availableBalance.toLocaleString()],
        ],
        headStyles: { fillColor: [234, 88, 12] },
      });
      let y = (doc as any).lastAutoTable.finalY + 8;
      doc.setFontSize(11); doc.text("AI Summary", 14, y);
      doc.setFontSize(9);
      doc.text(doc.splitTextToSize(summary || "N/A", 180), 14, y + 6);
      const blob = doc.output("blob");
      setShareBlob({ blob, filename: `reseller-report-${Date.now()}.pdf`, mimeType: "application/pdf" });
    } catch (e: any) {
      toast.error(e?.message || "শেয়ার লিংক তৈরি ব্যর্থ");
    } finally {
      setBuildingShare(false);
    }
  };

  return (
    <div className="bg-card rounded-lg border border-border p-5">
      <h2 className="font-display font-bold text-foreground mb-3 flex items-center gap-2">
        <FileDown className="w-5 h-5 text-primary" /> রিপোর্ট এক্সপোর্ট ও শেয়ার
      </h2>
      <p className="text-xs text-muted-foreground mb-4">
        AI সারাংশ সহ আপনার পুরো পারফরম্যান্স রিপোর্ট ডাউনলোড করুন।
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          onClick={exportCSV}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-success text-success-foreground text-sm font-medium hover:opacity-90"
        >
          <FileText className="w-4 h-4" /> CSV
        </button>
        <button
          onClick={exportPDF}
          disabled={loadingPdf}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-60"
        >
          {loadingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />} PDF
        </button>
        <button
          onClick={shareReport}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-accent text-accent-foreground text-sm font-medium hover:opacity-90"
        >
          শেয়ার
        </button>
        <button
          onClick={buildShareLink}
          disabled={buildingShare}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-60"
        >
          {buildingShare ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />} শেয়ার লিংক
        </button>
      </div>
      {shareBlob && (
        <Suspense fallback={null}><ShareLinkDialog
          open
          onClose={() => setShareBlob(null)}
          blob={shareBlob.blob}
          filename={shareBlob.filename}
          mimeType={shareBlob.mimeType}
          title="Reseller Performance Report"
        /></Suspense>
      )}
    </div>
  );
}
