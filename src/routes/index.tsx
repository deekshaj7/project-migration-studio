import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { fmtDate, fmtMoney, listPurchaseOrders, MONTH_LABELS } from "@/lib/po";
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

  const now = new Date();
  const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const thisMonth = ym(now);
  const raisedThisMonth = data.filter((r) => r.po_date?.startsWith(thisMonth)).length;
  const suppliers = new Set(data.map((r) => r.supplier_name.trim().toLowerCase())).size;
  const totals = totalsByCurrency(data);

  const recentlyUploaded = data.slice(0, 5);

  const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
  const activity = months.map((m) => ({ label: `${(MONTH_LABELS[m.getMonth()] ?? "").slice(0, 3)} ${m.getFullYear()}`, count: data.filter((r) => r.po_date?.startsWith(ym(m))).length }));
  const maxCount = Math.max(1, ...activity.map((a) => a.count));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Home page</h1>
      </div>

      {error && <p className="text-destructive">Could not load records: {(error as Error).message}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total Purchase Orders" value={isLoading ? "…" : String(data.length)} />
        <Stat label="POs Raised This Month" value={isLoading ? "…" : String(raisedThisMonth)} hint={`${MONTH_LABELS[now.getMonth()]} ${now.getFullYear()}`} />
        <div className="card-panel">
          <p className="text-sm text-muted-foreground">Total PO Value</p>
          {totals.length === 0 ? <p className="mt-1 text-3xl font-semibold text-heading">—</p> : (
            <ul className="mt-1 space-y-0.5">
              {totals.map(([cur, v]) => <li key={cur} className="text-lg font-semibold text-heading">{cur} {fmtMoney(v)}</li>)}
            </ul>
          )}
          {totals.length > 1 && <p className="mt-1 text-xs text-muted-foreground">Shown per currency</p>}
        </div>
        <Stat label="Number of Suppliers" value={isLoading ? "…" : String(suppliers)} />
      </div>

      {!isLoading && data.length === 0 ? (
        <div className="card-panel p-12 text-center">
          <FileText className="mx-auto h-10 w-10 text-muted-foreground" />
          <p className="mt-3 font-medium text-heading">No purchase orders yet</p>
          <p className="text-sm text-muted-foreground">Upload your first supplier PO to get started.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="min-w-0 space-y-3 lg:col-span-2">
            <h2 className="text-lg font-semibold text-heading">Recent PO Activity</h2>
            <div className="table-wrap"><table className="data-table">
              <thead><tr><th>PO Number</th><th>PO Date</th><th>Supplier</th><th>Project Code</th><th>Raised By</th></tr></thead>
              <tbody>{recentlyUploaded.map((r) => <tr key={r.id}>
                <td><Link to="/po/$id" params={{ id: r.id }} className="text-primary hover:underline">{r.po_number}</Link></td>
                <td>{fmtDate(r.po_date)}</td><td>{r.supplier_name}</td><td>{r.project_code}</td><td>{r.raised_by || "—"}</td>
              </tr>)}</tbody>
            </table></div>
          </section>
          <section className="card-panel">
            <h2 className="mb-4 text-sm font-semibold text-heading">Monthly PO Activity</h2>
            <ul className="space-y-2">
              {activity.map((a) => (
                <li key={a.label} className="flex items-center gap-3 text-sm">
                  <span className="w-20 shrink-0 text-muted-foreground">{a.label}</span>
                  <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${(a.count / maxCount) * 100}%` }} />
                  </span>
                  <span className="w-6 text-right font-medium text-heading">{a.count}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card-panel">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-semibold text-heading">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
