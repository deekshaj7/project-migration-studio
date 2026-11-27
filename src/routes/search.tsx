import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { fmtDate, fmtMoney, listPurchaseOrders } from "@/lib/po";
import { exportReport, type ExportFormat } from "@/lib/export";
import { useMemo } from "react";
import { enrichOrders, listStatuses, listCustomStatuses } from "@/lib/status";
import { PoDocumentActions } from "@/components/po-document-actions";
import { PoSearchControls, usePoSearch } from "@/components/po-search-controls";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export const Route = createFileRoute("/search")({
  head: () => ({
    meta: [
      { title: "Search POs — PO Management Portal" },
      { name: "description", content: "Search and filter purchase orders by any category and export matching records as Excel, PDF, Word or CSV." },
      { property: "og:title", content: "Search Purchase Orders" },
      { property: "og:description", content: "Universal PO search with combined filters, Excel, PDF, Word and CSV reports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SearchPage,
});


function SearchPage() {
  const navigate = useNavigate();
  const { data = [], isLoading, error } = useQuery({ queryKey: ["pos"], queryFn: listPurchaseOrders });
  const {data: statuses=new Map(), isLoading: loadingStatuses, error: statusError}=useQuery({queryKey:["po-status"],queryFn:listStatuses});
  const {data: customs=[]}=useQuery({queryKey:["custom-statuses"],queryFn:listCustomStatuses});
  const enriched=useMemo(()=>enrichOrders(data,statuses,customs),[data,statuses,customs]);
  const search = usePoSearch(enriched);
  const { result, summary } = search;
  const [exporting, setExporting] = useState(false);

  async function onExport(format: ExportFormat) {
    if (!result.pos.length) { toast.error("Nothing to export — no matching records."); return; }
    setExporting(true);
    try { await exportReport(result, summary, format); toast.success(`Exported ${result.pos.length} PO(s)`); }
    catch (e) { toast.error(`Export failed: ${(e as Error).message}`); }
    finally { setExporting(false); }
  }

  return (
    <div className="space-y-6">
      <h1 className="page-title">Search POs</h1>
      <PoSearchControls search={search} onPick={(po) => navigate({ to: "/po/$id", params: { id: po.id } })} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-heading">{isLoading ? "Loading…" : `${result.pos.length} purchase order${result.pos.length === 1 ? "" : "s"} found`}
            {result.partSearch && ` · ${result.items.length} matching part line${result.items.length === 1 ? "" : "s"}`}</p>
          <p className="text-sm text-muted-foreground">{summary.length ? summary.join(" · ") : "No filters — showing all records"}</p>
        </div>
        <div className="flex gap-2 no-print">
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button disabled={exporting || isLoading || loadingStatuses || !!error || !!statusError || !result.pos.length}><Download /> {exporting ? "Exporting…" : "EXPORT"}</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {([ ["xlsx", "Excel (.xlsx)"], ["pdf", "PDF (.pdf)"], ["docx", "Word (.docx)"], ["csv", "CSV (.csv)"] ] as const).map(([format, label]) => <DropdownMenuItem key={format} onSelect={() => void onExport(format)}>{label}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {error && <p className="text-destructive">Could not load records: {(error as Error).message}</p>}

      {result.partSearch && result.items.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-heading">Matching Parts</h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Part Number</th><th>Description</th><th>HSN</th><th className="text-right">Qty</th><th className="text-right">Unit Price</th><th>PO Number</th><th>PO Date</th><th>Supplier</th><th>Project</th><th>Raised By</th><th>On Behalf Of</th><th className="no-print"></th></tr></thead>
              <tbody>
                {result.items.map(({ po, item }) => (
                  <tr key={item.id} className="cursor-pointer" onClick={e=>{if(!(e.target as HTMLElement).closest("a,button,input")) navigate({to:"/po/$id",params:{id:po.id}});}}> 
                    <td className="font-medium text-heading">{item.part_number || "—"}</td>
                    <td className="max-w-xs whitespace-normal">{item.part_description || "—"}</td>
                    <td>{item.hsn_code || "—"}</td>
                    <td className="text-right">{item.quantity ?? "—"}</td>
                    <td className="text-right">{fmtMoney(item.unit_price)}</td>
                    <td><Link to="/po/$id" params={{ id: po.id }} className="text-primary hover:underline">{po.po_number}</Link></td>
                    <td>{fmtDate(po.po_date)}</td><td>{po.supplier_name}</td><td>{po.project_code}</td><td>{po.raised_by || "—"}</td><td>{po.on_behalf_of || "—"}</td>
                    <td className="no-print"><PoDocumentActions po={po} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="space-y-2">
        {result.partSearch && <h2 className="text-lg font-semibold text-heading">Purchase Orders</h2>}
        <div className="table-wrap">
          {!isLoading && result.pos.length === 0 ? (
            <p className="p-8 text-center text-muted-foreground">{data.length ? "No purchase orders match these filters." : "No purchase orders have been uploaded yet."}</p>
          ) : (
            <table className="data-table">
              <thead><tr><th>PO Number</th><th>PO Raised Date</th><th>Supplier</th><th>Project Code</th><th className="text-right">Line Items</th><th className="text-right">Total PO Value</th><th>Raised By</th><th>On Behalf Of</th><th>Uploaded By</th><th>Current Status</th><th className="no-print"></th></tr></thead>
              <tbody>
                {result.pos.map((p) => (
                  <tr key={p.id} className="cursor-pointer" onClick={e=>{if(!(e.target as HTMLElement).closest("a,button,input")) navigate({to:"/po/$id",params:{id:p.id}});}}> 
                    <td><Link to="/po/$id" params={{id:p.id}} className="font-medium text-primary hover:underline">{p.po_number}</Link></td>
                    <td>{fmtDate(p.po_date)}</td><td>{p.supplier_name}</td><td>{p.project_code}</td>
                    <td className="text-right">{p.po_line_items?.length ?? 0}</td>
                    <td className="text-right">{p.currency ? `${p.currency} ` : ""}{fmtMoney(p.total_price)}</td>
                    <td>{p.raised_by || "—"}</td><td>{p.on_behalf_of || "—"}</td><td>{p.uploaded_by || "—"}</td><td>{p.workflow_status}</td>
                    <td className="space-x-2 whitespace-nowrap no-print">
                      <Link to="/po/$id" params={{ id: p.id }} className="btn btn-outline btn-sm">View Details</Link>
                      <PoDocumentActions po={p} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
