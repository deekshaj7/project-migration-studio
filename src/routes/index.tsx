import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { enrichOrders, listStatuses, listCustomStatuses } from "@/lib/status";
import { currentStage, STAGES } from "@/lib/workflow";
import { ExportMenu } from "@/components/export-menu";
import { runSearch } from "@/lib/search";
import { FileText } from "lucide-react";
import { fmtDate, fmtMoney, listPurchaseOrders } from "@/lib/po";
import { totalsByCurrency } from "@/lib/search";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Home page — PO Management Portal" },
      { name: "description", content: "Track supplier purchase orders, parts and PO documents for engineering." },
      { property: "og:title", content: "Home page — PO Management Portal" },
      { property: "og:description", content: "Track supplier purchase orders, parts and PO documents." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { data = [], isLoading, error } = useQuery({ queryKey: ["pos"], queryFn: listPurchaseOrders });

  const {data:statuses=new Map(),isLoading:loadingStatuses}=useQuery({queryKey:["po-status"],queryFn:listStatuses});
  const {data:customs=[]}=useQuery({queryKey:["custom-statuses"],queryFn:listCustomStatuses});
  const enriched=enrichOrders(data,statuses,customs);
  const loading=isLoading||loadingStatuses;
  const stageCount=(k:string)=>data.filter(p=>currentStage(statuses.get(p.id))===k).length;
  const counts=[{key:"all",label:"Total POs",count:data.length},...STAGES.filter(s=>s.key!=="custom").map(s=>({key:s.key,label:s.label,count:stageCount(s.key)}))];
  const others=stageCount("custom");
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const raisedThisMonth = data.filter((r) => r.po_date?.startsWith(thisMonth)).length;
  const suppliers = new Set(data.map((r) => r.supplier_name.trim().toLowerCase())).size;
  const totals = totalsByCurrency(data);
  const recent = enriched.slice(0, 6);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="page-title">Home page</h1><p className="text-sm text-muted-foreground">Purchase order overview</p></div>
        <ExportMenu result={runSearch(enriched,[])} filters={[]} disabled={loading} />
      </div>
      {error && <p className="text-destructive">Could not load records: {(error as Error).message}</p>}

      <section className="space-y-3" aria-label="PO status">
        <div className="flex items-center justify-between"><h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">PO status</h2>{others>0&&<Link to="/status" search={{tab:"custom"}} className="text-sm text-primary hover:underline">Others: {others}</Link>}</div>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">{counts.map(c=><Link key={c.key} to="/status" search={{tab:c.key}} className="rounded-md border border-border bg-card p-4 transition-colors hover:bg-muted"><p className="text-sm text-muted-foreground">{c.label}</p><p className="mt-2 text-3xl font-semibold text-heading">{loading?"…":c.count}</p></Link>)}</div>
      </section>

      <section className="grid gap-3 rounded-md border border-border bg-card p-4 text-sm sm:grid-cols-3" aria-label="Summary">
        <div><p className="text-muted-foreground">Raised this month</p><p className="text-xl font-semibold text-heading">{isLoading?"…":raisedThisMonth}</p></div>
        <div><p className="text-muted-foreground">Suppliers</p><p className="text-xl font-semibold text-heading">{isLoading?"…":suppliers}</p></div>
        <div><p className="text-muted-foreground">Total PO value</p>{totals.length===0?<p className="text-xl font-semibold text-heading">—</p>:totals.map(([cur,v])=><p key={cur} className="text-xl font-semibold text-heading">{cur} {fmtMoney(v)}</p>)}</div>
      </section>

      {!isLoading && data.length === 0 ? (
        <div className="card-panel p-12 text-center">
          <FileText className="mx-auto h-10 w-10 text-muted-foreground" />
          <p className="mt-3 font-medium text-heading">No purchase orders yet</p>
          <p className="text-sm text-muted-foreground">Upload your first supplier PO to get started.</p>
        </div>
      ) : (
        <section className="min-w-0 space-y-3">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-heading">Recent POs</h2><Link to="/search" className="text-sm text-primary hover:underline">View all</Link></div>
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>PO Number</th><th>PO Date</th><th>Supplier</th><th>Status</th><th>Raised By</th><th>On Behalf Of</th></tr></thead>
            <tbody>{recent.map((r) => <tr key={r.id}>
              <td><Link to="/po/$id" params={{ id: r.id }} className="font-semibold text-primary hover:underline">{r.po_number}</Link></td>
              <td>{fmtDate(r.po_date)}</td><td>{r.supplier_name}</td><td><span className="status-chip status-chip-done">{r.workflow_status}</span></td><td>{r.raised_by || "—"}</td><td>{r.on_behalf_of || "—"}</td>
            </tr>)}</tbody>
          </table></div>
        </section>
      )}
    </div>
  );
}
