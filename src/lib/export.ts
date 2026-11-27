import { itemCount } from "@/lib/po";
import type { SearchResult } from "@/lib/search";

export type ExportFormat = "xlsx" | "pdf" | "docx" | "csv";
export const SUMMARY_HEADERS = ["PO Number", "PO Date", "Supplier", "Project Code", "Raised By", "On Behalf Of", "Uploaded By", "Number of Line Items", "Total PO Value", "Currency", "Project Name", "Current Status", "Pending Action / Description", "Last Updated", "Responsible Person", "Invoice Number", "Receipt Type", "Received Quantity", "Total Quantity"];
export const ITEM_HEADERS = ["PO Number", "PO Date", "Supplier", "Project Code", "Raised By", "On Behalf Of", "Part Number", "Part Description", "HSN Code", "Quantity", "Unit Price", "Total Price", "Currency"];
export function reportData(result: SearchResult) {
  return {
    summary: result.pos.map((p) => [p.po_number, p.po_date ?? "", p.supplier_name, p.project_code ?? "", p.raised_by ?? "", p.on_behalf_of ?? "", p.uploaded_by ?? "", itemCount(p), p.total_price ?? "", p.currency ?? "", p.project_name ?? "", p.workflow_status ?? "Material receipt pending", p.pending_action ?? "PO uploaded. Material receipt pending.", p.workflow_updated_at ?? p.created_at ?? "", p.responsible_person ?? p.raised_by ?? "", p.invoice_number ?? "", p.receipt_type ?? "none", p.received_quantity ?? "", p.total_quantity ?? ""]),
    items: result.items.map(({ po: p, item: i }) => [p.po_number, p.po_date ?? "", p.supplier_name, p.project_code ?? "", p.raised_by ?? "", p.on_behalf_of ?? "", i.part_number ?? "", i.part_description ?? "", i.hsn_code ?? "", i.quantity ?? "", i.unit_price ?? "", i.total_price ?? "", p.currency ?? ""]),
  };
}
const csvCell = (value: string | number) => {
  const text = String(value);
  const safe = /^[=+@\-\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};
export function reportCsv(result: SearchResult) {
  // A single rectangular CSV: one row per matching item (or one summary row for a PO without items).
  const headers = [...SUMMARY_HEADERS, ...ITEM_HEADERS.slice(6, 12)];
  const data = reportData(result);
  const rows = data.summary.flatMap((summary) => {
    const details = data.items.filter((line) => line[0] === summary[0]);
    return details.length ? details.map((line) => [...summary, ...line.slice(6, 12)]) : [[...summary, ...Array(6).fill("")]];
  });
  return "\uFEFF" + [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export async function generateReport(result: SearchResult, filters: string[], format: ExportFormat): Promise<Blob> {
  const data = reportData(result);
  const generated = new Date().toLocaleString("en-IN");
  const filterText = filters.length ? filters.join("; ") : "None (all records)";
  if (format === "csv") return new Blob([reportCsv(result)], { type: "text/csv;charset=utf-8" });
  if (format === "xlsx") {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    wb.creator = "PO Management Portal"; wb.created = new Date();
    for (const [name, headers, rows] of [["PO Summary", SUMMARY_HEADERS, data.summary], ["PO Line Items", ITEM_HEADERS, data.items]] as const) {
      const sheet = wb.addWorksheet(name);
      sheet.columns = headers.map((header) => ({ header, width: header.includes("Description") ? 40 : 22 }));
      sheet.addRows(rows.map(row=>row.map((value,index)=>{
        const heading=headers[index] || '';
        if((heading==='PO Date'||heading==='Last Updated') && typeof value==='string' && value) { const date=new Date(value); return Number.isNaN(date.getTime())?value:date; }
        return value;
      })));
      headers.forEach((heading,index)=>{const column=sheet.getColumn(index+1);if(heading==='PO Date')column.numFmt='dd mmm yyyy';if(heading==='Last Updated')column.numFmt='dd mmm yyyy hh:mm';if(['Total PO Value','Unit Price','Total Price'].includes(heading))column.numFmt='#,##0.00';});
      sheet.getRow(1).font = { bold: true };
      sheet.views = [{ state: "frozen", ySplit: 1 }];
      sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
    }
    const info = wb.addWorksheet("Report Info");
    info.addRows([["PO Management Portal"], ["Generated", generated], ["Filters", filterText], ["Purchase orders", result.pos.length], ["Matching line items", result.items.length]]);
    info.getColumn(1).width = 25; info.getColumn(2).width = 80;
    const bytes = await wb.xlsx.writeBuffer();
    return new Blob([new Uint8Array(bytes)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  if (format === "pdf") {
    const { jsPDF } = await import("jspdf");
    const { autoTable } = await import("jspdf-autotable");
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a3" });
    pdf.setFontSize(18); pdf.text("PO Management Portal — Report", 14, 17);
    pdf.setFontSize(10); pdf.text(`Generated: ${generated}`, 14, 25);
    const lines = pdf.splitTextToSize(`Applied filters: ${filterText}`, 390);
    pdf.text(lines, 14, 32);
    autoTable(pdf, { head: [SUMMARY_HEADERS], body: data.summary, startY: 38 + lines.length * 4, styles: { fontSize: 8, cellPadding: 2 }, margin: 14 });
    pdf.addPage(); pdf.setFontSize(15); pdf.text("PO Line Items", 14, 18);
    autoTable(pdf, { head: [ITEM_HEADERS], body: data.items, startY: 25, styles: { fontSize: 8, cellPadding: 2 }, margin: 14 });
    for (let i = 1; i <= pdf.getNumberOfPages(); i++) {
      pdf.setPage(i); pdf.setFontSize(9); pdf.text(`Page ${i} of ${pdf.getNumberOfPages()}`, 14, 288);
    }
    return pdf.output("blob");
  }
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, HeadingLevel, WidthType, PageOrientation } = await import("docx");
  const table = (headers: string[], rows: (string | number)[][]) => new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headers, ...rows].map((row, i) => new TableRow({ tableHeader: i === 0, children: row.map((cell) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: String(cell), bold: i === 0, size: 16 })] })] })) })),
  });
  const document = new Document({ sections: [{ properties: { page: { size: { orientation: PageOrientation.LANDSCAPE } } }, children: [
    new Paragraph({ text: "PO Management Portal — Report", heading: HeadingLevel.TITLE }),
    new Paragraph(`Generated: ${generated}`), new Paragraph(`Applied filters: ${filterText}`),
    new Paragraph({ text: "PO Summary", heading: HeadingLevel.HEADING_1 }), table(SUMMARY_HEADERS, data.summary),
    new Paragraph({ text: "PO Line Items", heading: HeadingLevel.HEADING_1 }), table(ITEM_HEADERS, data.items),
  ] }] });
  return Packer.toBlob(document);
}
export async function exportReport(result: SearchResult, filters: string[], format: ExportFormat) {
  const blob = await generateReport(result, filters, format);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a"); anchor.href = url;
  anchor.download = `PO_Report_${new Date().toISOString().slice(0, 10)}.${format}`;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const exportToExcel = (result: SearchResult, filters: string[]) => exportReport(result, filters, "xlsx");
