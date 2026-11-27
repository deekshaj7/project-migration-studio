import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ExportMenu } from "@/components/export-menu";
import { runSearch } from "@/lib/search";
import { enrichOrders, listStatuses, listCustomStatuses } from "@/lib/status";
import { ArrowLeft } from "lucide-react";
import { PoDocumentActions } from "@/components/po-document-actions";
import { PoStatusPanel } from "@/components/po-status-panel";
import { fmtDate, fmtDateTime, fmtMoney, getPurchaseOrder } from "@/lib/po";

export const Route = createFileRoute("/po/$id")({
  head: () => ({
    meta: [
      { title: "Purchase Order Details — PO Management Portal" },
      { name: "description", content: "Full details and original document for a supplier purchase order." },
      { property: "og:title", content: "Purchase Order Details" },
      { property: "og:description", content: "Full details and original document for a purchase order." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PODetails,
});

function PODetails() {
  const { id } = Route.useParams();
  const { data: po, isLoading, error } = useQuery({ queryKey: ["po", id], queryFn: () => getPurchaseOrder(id) });

  const {data:statuses=new Map()}=useQuery({queryKey:["po-status"],queryFn:listStatuses});
  const {data:customs=[]}=useQuery({queryKey:["custom-statuses"],queryFn:listCustomStatuses});
  const back = <Link to="/" className="btn btn-outline"><ArrowLeft className="h-4 w-4" /> Back to Home page</Link>;
  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (error) return <div className="space-y-4"><p className="text-destructive">{(error as Error).message}</p>{back}</div>;
  if (!po) return <div className="space-y-4"><p className="text-muted-foreground">Purchase order not found.</p>{back}</div>;

  const items = [...(po.po_line_items ?? [])].sort((a, b) => a.line_no - b.line_no);
  const fields: [string, string][] = [
    ["PO Number", po.po_number], ["PO Date", fmtDate(po.po_date)], ["Supplier", po.supplier_name],
    ["Project Code", po.project_code], ["Project Name", po.project_name || "—"], ["Raised By", po.raised_by || "—"], ["On Behalf Of", po.on_behalf_of || "—"], ["Uploaded By", po.uploaded_by || "—"],
    ["Uploaded On", fmtDateTime(po.created_at)], ["Currency", po.currency || "—"],
    ...(items.length ? [] : ([
      ["Part Number", po.part_number || "—"], ["HSN Code", po.hsn_code || "—"],
      ["Quantity", po.quantity?.toString() ?? "—"], ["Unit Price", fmtMoney(po.unit_price)],
    ] as [string, string][])),
    ["Total Price", fmtMoney(po.total_price)],
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">PO {po.po_number}</h1>
          <p className="mt-1 text-sm text-heading">Raised by <span className="font-semibold">{po.raised_by || "—"}</span> · On behalf of <span className="font-semibold">{po.on_behalf_of || "—"}</span></p>
        </div>
        <div className="flex flex-wrap gap-2 no-print"><Button variant="outline" onClick={()=>window.history.back()}><ArrowLeft /> Back</Button>{back}</div>
      </div>
      <ExportMenu result={runSearch(enrichOrders([po],statuses,customs),[])} filters={[`PO: ${po.po_number}`]} />
      <div className="card-panel">
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {fields.map(([k, val]) => (
            <div key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="font-medium text-heading">{val}</dd></div>
          ))}
          {!items.length && <div className="sm:col-span-2"><dt className="text-sm text-muted-foreground">Part Description</dt><dd className="whitespace-pre-wrap text-heading">{po.part_description || "—"}</dd></div>}
          {po.supplier_details && <div className="sm:col-span-2"><dt className="text-sm text-muted-foreground">Supplier Details</dt><dd className="whitespace-pre-wrap text-heading">{po.supplier_details}</dd></div>}
          <div className="sm:col-span-2"><dt className="text-sm text-muted-foreground">Notes</dt><dd className="whitespace-pre-wrap text-heading">{po.notes || "—"}</dd></div>
        </dl>
      </div>
      {items.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>#</th><th>Part Number</th><th>Description</th><th>HSN</th><th className="text-right">Qty</th><th>Unit</th><th className="text-right">Unit Price</th><th className="text-right">Total</th><th>Other Details</th></tr></thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td>{i.line_no}</td><td className="font-medium text-heading">{i.part_number || "—"}</td>
                  <td className="whitespace-normal">{i.part_description || "—"}</td><td>{i.hsn_code || "—"}</td>
                  <td className="text-right">{i.quantity ?? "—"}</td><td>{i.unit || "—"}</td><td className="text-right">{fmtMoney(i.unit_price)}</td><td className="text-right">{fmtMoney(i.total_price)}</td><td className="whitespace-normal text-xs">{i.other_details || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <PoStatusPanel po={po} showPoLink={false} />
      <div className="card-panel">
        <h2 className="mb-3 text-lg font-semibold text-heading">Original Document</h2>
        {po.pdf_path ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-2 text-sm text-muted-foreground">{po.original_filename}</span>
            <PoDocumentActions po={po} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No PDF was uploaded for this purchase order.</p>
        )}
      </div>
    </div>
  );
}
