import { toast } from "sonner";

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvEscape(v: any) {
  const s = String(v ?? "");
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export interface ExportRecord {
  role?: string;
  title?: string;
  content: string;
  meta?: Record<string, any>;
}

export function exportRecordsCSV(records: ExportRecord[], filename: string, header = "Mega Multi Shop - AI Export") {
  const lines: string[] = [];
  lines.push(header);
  lines.push(`Generated,${new Date().toLocaleString()}`);
  lines.push("");
  lines.push("Role/Title,Content,Meta");
  records.forEach((r) => {
    lines.push(
      `${csvEscape(r.role || r.title || "")},${csvEscape(r.content)},${csvEscape(
        r.meta ? JSON.stringify(r.meta) : ""
      )}`
    );
  });
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  download(blob, filename.endsWith(".csv") ? filename : `${filename}.csv`);
  toast.success("CSV ডাউনলোড হয়েছে");
}

export async function exportRecordsPDF(records: ExportRecord[], filename: string, title = "Mega Multi Shop - AI Export") {
  const { default: jsPDF } = await import("jspdf");
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 18;

  doc.setFontSize(15);
  doc.text(title, margin, y);
  y += 6;
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text(`Generated: ${new Date().toLocaleString()}`, margin, y);
  doc.setTextColor(0);
  y += 8;

  records.forEach((r, i) => {
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    const heading = `${i + 1}. ${r.role || r.title || ""}`;
    doc.text(heading, margin, y);
    y += 5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(r.content || "-", pageWidth - margin * 2);
    lines.forEach((line: string) => {
      if (y > pageHeight - 15) {
        doc.addPage();
        y = 18;
      }
      doc.text(line, margin, y);
      y += 4.5;
    });

    if (r.meta) {
      doc.setFontSize(8);
      doc.setTextColor(120);
      const metaStr = Object.entries(r.meta)
        .map(([k, v]) => `${k}: ${v}`)
        .join(" • ");
      const metaLines = doc.splitTextToSize(metaStr, pageWidth - margin * 2);
      metaLines.forEach((l: string) => {
        if (y > pageHeight - 15) {
          doc.addPage();
          y = 18;
        }
        doc.text(l, margin, y);
        y += 4;
      });
      doc.setTextColor(0);
    }
    y += 4;
  });

  doc.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
  toast.success("PDF ডাউনলোড হয়েছে");
}

export async function shareText(text: string, title = "Mega Multi Shop") {
  if ((navigator as any).share) {
    try {
      await (navigator as any).share({ title, text });
      return;
    } catch {}
  }
  await navigator.clipboard.writeText(text);
  toast.success("কপি হয়েছে");
}

export function buildRecordsCSVBlob(records: ExportRecord[], filename: string, header = "Mega Multi Shop - AI Export") {
  const lines: string[] = [];
  lines.push(header);
  lines.push(`Generated,${new Date().toLocaleString()}`);
  lines.push("");
  lines.push("Role/Title,Content,Meta");
  records.forEach((r) => {
    lines.push(
      `${csvEscape(r.role || r.title || "")},${csvEscape(r.content)},${csvEscape(
        r.meta ? JSON.stringify(r.meta) : ""
      )}`
    );
  });
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  return { blob, filename: filename.endsWith(".csv") ? filename : `${filename}.csv`, mimeType: "text/csv" };
}

export async function buildRecordsPDFBlob(records: ExportRecord[], filename: string, title = "Mega Multi Shop - AI Export") {
  const { default: jsPDF } = await import("jspdf");
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 18;

  doc.setFontSize(15);
  doc.text(title, margin, y);
  y += 6;
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text(`Generated: ${new Date().toLocaleString()}`, margin, y);
  doc.setTextColor(0);
  y += 8;

  records.forEach((r, i) => {
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text(`${i + 1}. ${r.role || r.title || ""}`, margin, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(r.content || "-", pageWidth - margin * 2);
    lines.forEach((line: string) => {
      if (y > pageHeight - 15) { doc.addPage(); y = 18; }
      doc.text(line, margin, y);
      y += 4.5;
    });
    if (r.meta) {
      doc.setFontSize(8);
      doc.setTextColor(120);
      const metaStr = Object.entries(r.meta).map(([k, v]) => `${k}: ${v}`).join(" • ");
      const metaLines = doc.splitTextToSize(metaStr, pageWidth - margin * 2);
      metaLines.forEach((l: string) => {
        if (y > pageHeight - 15) { doc.addPage(); y = 18; }
        doc.text(l, margin, y);
        y += 4;
      });
      doc.setTextColor(0);
    }
    y += 4;
  });

  const blob = doc.output("blob");
  return { blob, filename: filename.endsWith(".pdf") ? filename : `${filename}.pdf`, mimeType: "application/pdf" };
}

