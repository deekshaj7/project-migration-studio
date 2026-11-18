import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { fmtDate, listPurchaseOrders, type PurchaseOrder } from "@/lib/po";
import { CHECKS, groupByStatus, listStatuses, type PoStatus, type StatusGroups } from "@/lib/status";
import { PoSearchControls, usePoSearch } from "@/components/po-search-controls";
import { PoStatusPanel } from "@/components/po-status-panel";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/status")({
  head: () => ({
    meta: [
      { title: "Invoices / PO Status — PO Management Portal" },
      { name: "description", content: "Track materials received, invoice submitted and GRN closed for each purchase order, with saved comments." },
      { property: "og:title", content: "Invoices / PO Status" },
      { property: "og:description", content: "Checklist and comment history for every purchase order, grouped by status." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StatusPage,
});

const SECTIONS: { key: keyof StatusGroups; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "materials_received", label: "Materials received" },
  { key: "invoice_submitted", label: "Invoice submitted" },
  { key: "grn_closed", label: "GRN closed" },
  { key: "all", label: "All POs" },
];

function StatusPage() {
  const { data = [], isLoading, error } = useQuery({ queryKey: ["pos"], queryFn: listPurchaseOrders });
  const { data: statuses = new Map<string, PoStatus>() } = useQuery({ queryKey: ["po-status"], queryFn: listStatuses });
  const search = usePoSearch(data);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const groups = useMemo(() => groupByStatus(search.result.pos, statuses), [search.result.pos, statuses]);
  const selected = data.find((p) => p.id === selectedId) ?? null;

  const select = (po: PurchaseOrder) => {
    setSelectedId(po.id);
    requestAnimationFrame(() => document.getElementById("selected-po")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <div className="space-y-6">
      <h1 className="page-title">Invoices / PO Status</h1>
      <PoSearchControls search={search} onPick={select} />

      {selected && (
        <div id="selected-po" className="scroll-mt-4 space-y-2">
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={() => setSelectedId(null)}><X className="h-4 w-4" /> Close</Button>
          </div>
          <PoStatusPanel po={selected} />
        </div>
      )}

      {error && <p className="text-destructive">Could not load records: {(error as Error).message}</p>}
      <p className="text-sm text-muted-foreground">{search.summary.length ? search.summary.join(" · ") : "No filters — showing all records"}</p>

      <Tabs defaultValue="pending">
        <TabsList className="h-auto flex-wrap justify-start">
          {SECTIONS.map((s) => <TabsTrigger key={s.key} value={s.key}>{s.label} ({groups[s.key].length})</TabsTrigger>)}
        </TabsList>
        {SECTIONS.map((s) => (
          <TabsContent key={s.key} value={s.key} className="mt-3">
            <StatusTable pos={groups[s.key]} statuses={statuses} loading={isLoading} selectedId={selectedId} onSelect={select} empty={data.length ? `No POs under ${s.label}.` : "No purchase orders have been uploaded yet."} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function StatusTable({ pos, statuses, loading, selectedId, onSelect, empty }: {
  pos: PurchaseOrder[]; statuses: Map<string, PoStatus>; loading: boolean; selectedId: string | null; onSelect: (po: PurchaseOrder) => void; empty: string;
}) {
  if (loading) return <p className="text-muted-foreground">Loading…</p>;
  if (!pos.length) return <div className="table-wrap"><p className="p-8 text-center text-muted-foreground">{empty}</p></div>;
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead><tr><th>PO Number</th><th>PO Date</th><th>Supplier</th><th>Project Code</th><th>Raised By</th><th>On Behalf Of</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {pos.map((po) => {
            const s = statuses.get(po.id);
            const done = CHECKS.filter((c) => s?.[c.key]);
            return (
              <tr key={po.id} className={po.id === selectedId ? "bg-muted" : undefined}>
                <td className="font-medium text-heading">{po.po_number}</td>
                <td>{fmtDate(po.po_date)}</td><td>{po.supplier_name}</td><td>{po.project_code}</td>
                <td>{po.raised_by || "—"}</td><td>{po.on_behalf_of || "—"}</td>
                <td className="space-x-1">
                  {done.length ? done.map((c) => <span key={c.key} className="status-chip status-chip-done">{c.label}</span>)
                    : <span className="status-chip status-chip-pending">Pending</span>}
                </td>
                <td><Button size="sm" variant={po.id === selectedId ? "default" : "outline"} onClick={() => onSelect(po)}>{po.id === selectedId ? "Selected" : "Select"}</Button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
