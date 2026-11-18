import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Download, Plus, Search, X } from "lucide-react";
import { fmtDate, fmtMoney, listPurchaseOrders, MONTH_LABELS } from "@/lib/po";
import { describeConditions, FIELDS, isActive, runSearch, searchSuggestions, type Condition, type Field } from "@/lib/search";
import { exportReport, type ExportFormat } from "@/lib/export";
import { PoDocumentActions } from "@/components/po-document-actions";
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

const blank = (field: Field = "po_number"): Condition => ({ field, value: "", value2: "" });

function SearchPage() {
  const { data = [], isLoading, error } = useQuery({ queryKey: ["pos"], queryFn: listPurchaseOrders });
  const [conds, setConds] = useState<Condition[]>([blank()]);
  const [applied, setApplied] = useState<Condition[]>([]);
  const [exporting, setExporting] = useState(false);
  const [query, setQuery] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);

  const years = useMemo(() => [...new Set(data.map((r) => r.po_date?.slice(0, 4)).filter(Boolean) as string[])].sort().reverse(), [data]);
  const result = useMemo(() => runSearch(data, applied, query), [data, applied, query]);
  const suggestions = useMemo(() => searchSuggestions(runSearch(data, applied).pos, query), [data, applied, query]);
  const summary = [...(query.trim() ? [`Search: ${query.trim()}`] : []), ...describeConditions(applied, MONTH_LABELS)];

  const update = (i: number, patch: Partial<Condition>) => setConds(conds.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const apply = () => setApplied(conds.filter(isActive));
  const clear = () => { setConds([blank()]); setApplied([]); setQuery(""); setShowSuggestions(false); };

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

      <div className="relative no-print" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setShowSuggestions(false); }}>
        <label htmlFor="normal-search" className="mb-2 block text-sm font-medium text-heading">Search</label>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <input id="normal-search" type="search" className="field pl-10" placeholder="Type to search…" value={query}
              role="combobox" aria-autocomplete="list" aria-expanded={showSuggestions && !!query.trim()}
              aria-controls="search-suggestions" autoComplete="off"
              onFocus={() => setShowSuggestions(true)}
              onChange={(e) => { setQuery(e.target.value); setShowSuggestions(true); }}
              onKeyDown={(e) => {
                if (e.key === "Escape" || e.key === "Enter") setShowSuggestions(false);
                if (e.key === "ArrowDown") { e.preventDefault(); document.getElementById("search-suggestion-0")?.focus(); }
              }} />
          </div>
          {query && <Button variant="outline" size="icon" aria-label="Clear search" onClick={() => { setQuery(""); setShowSuggestions(false); }}><X className="h-4 w-4" /></Button>}
        </div>
        {showSuggestions && query.trim() && (
          <ul id="search-suggestions" role="listbox" aria-label="Available matches" className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-border bg-background shadow-md">
            {suggestions.slice(0, 30).map((entry, i) => (
              <li key={`${entry.field}:${entry.value}`} role="presentation">
                <Button id={`search-suggestion-${i}`} type="button" variant="ghost" role="option" aria-selected={false}
                  className="h-auto w-full justify-between gap-3 rounded-none px-3 py-2 text-left whitespace-normal"
                  onClick={() => { setQuery(entry.value); setShowSuggestions(false); document.getElementById("normal-search")?.focus(); setShowSuggestions(false); }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") { setShowSuggestions(false); document.getElementById("normal-search")?.focus(); setShowSuggestions(false); }
                    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                      e.preventDefault();
                      const next = i + (e.key === "ArrowDown" ? 1 : -1);
                      if (next < 0) document.getElementById("normal-search")?.focus();
                      else document.getElementById(`search-suggestion-${next}`)?.focus();
                    }
                  }}>
                  <span className="min-w-0 break-all">{entry.value}</span><span className="shrink-0 text-xs text-muted-foreground">{entry.label}</span>
                </Button>
              </li>
            ))}
            {!suggestions.length && <li className="p-3 text-sm text-muted-foreground">No matching values</li>}
          </ul>
        )}
      </div>

      <form className="card-panel space-y-3 no-print" onSubmit={(e) => { e.preventDefault(); apply(); }}>
        {conds.map((c, i) => (
          <div key={i} className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {i > 0 && <span className="text-xs font-semibold uppercase text-muted-foreground sm:w-10">and</span>}
            <select aria-label="Search / Filter By" className="field sm:w-60" value={c.field} onChange={(e) => update(i, { field: e.target.value as Field, value: "", value2: "" })}>
              {FIELDS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
            <ValueInput c={c} years={years} suggestionId={`filter-suggestions-${i}`} suggestions={searchSuggestions(data, c.value, c.field).map((s) => s.value)} onChange={(p) => update(i, p)} />
            {conds.length > 1 && (
              <Button type="button" className="btn btn-ghost btn-sm" aria-label="Remove filter" onClick={() => setConds(conds.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
            )}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button type="button" className="btn btn-ghost" onClick={() => setConds([...conds, blank("supplier")])}><Plus className="h-4 w-4" /> Add Filter</Button>
          <div className="flex-1" />
          <Button type="button" className="btn btn-outline" onClick={clear}>Clear Filters</Button>
          <Button type="submit" className="btn btn-primary"><Search className="h-4 w-4" /> Apply Filters</Button>
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-heading">{isLoading ? "Loading…" : `${result.pos.length} purchase order${result.pos.length === 1 ? "" : "s"} found`}
            {result.partSearch && ` · ${result.items.length} matching part line${result.items.length === 1 ? "" : "s"}`}</p>
          <p className="text-sm text-muted-foreground">{summary.length ? summary.join(" · ") : "No filters — showing all records"}</p>
        </div>
        <div className="flex gap-2 no-print">
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button disabled={exporting || isLoading || !result.pos.length}><Download /> {exporting ? "Exporting…" : "EXPORT"}</Button></DropdownMenuTrigger>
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
                  <tr key={item.id}>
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
              <thead><tr><th>PO Number</th><th>PO Raised Date</th><th>Supplier</th><th>Project Code</th><th className="text-right">Line Items</th><th className="text-right">Total PO Value</th><th>Raised By</th><th>On Behalf Of</th><th>Uploaded By</th><th className="no-print"></th></tr></thead>
              <tbody>
                {result.pos.map((p) => (
                  <tr key={p.id}>
                    <td className="font-medium text-heading">{p.po_number}</td>
                    <td>{fmtDate(p.po_date)}</td><td>{p.supplier_name}</td><td>{p.project_code}</td>
                    <td className="text-right">{p.po_line_items?.length ?? 0}</td>
                    <td className="text-right">{p.currency ? `${p.currency} ` : ""}{fmtMoney(p.total_price)}</td>
                    <td>{p.raised_by || "—"}</td><td>{p.on_behalf_of || "—"}</td><td>{p.uploaded_by || "—"}</td>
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

function ValueInput({ c, years, onChange, suggestions, suggestionId }: { c: Condition; years: string[]; onChange: (p: Partial<Condition>) => void; suggestions: string[]; suggestionId: string }) {
  if (c.field === "month") {
    return (
      <div className="flex flex-1 gap-2">
        <select aria-label="Month" className="field" value={c.value} onChange={(e) => onChange({ value: e.target.value })}>
          <option value="">Select month</option>
          {MONTH_LABELS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, "0")}>{m}</option>)}
        </select>
        <select aria-label="Year" className="field" value={c.value2 ?? ""} onChange={(e) => onChange({ value2: e.target.value })}>
          <option value="">Any year</option>
          {years.map((y) => <option key={y}>{y}</option>)}
        </select>
      </div>
    );
  }
  if (c.field === "year") {
    return (
      <select aria-label="Year" className="field flex-1" value={c.value} onChange={(e) => onChange({ value: e.target.value })}>
        <option value="">Select year</option>
        {years.map((y) => <option key={y}>{y}</option>)}
      </select>
    );
  }
  if (c.field === "date_range") {
    return (
      <div className="flex flex-1 items-center gap-2">
        <input type="date" aria-label="From date" className="field" value={c.value} onChange={(e) => onChange({ value: e.target.value })} />
        <span className="text-sm text-muted-foreground">to</span>
        <input type="date" aria-label="To date" className="field" value={c.value2 ?? ""} onChange={(e) => onChange({ value2: e.target.value })} />
      </div>
    );
  }
  return <><input aria-label="Search value" className="field flex-1" list={suggestionId} autoComplete="off" placeholder="Type to search (partial match)…" value={c.value} onChange={(e) => onChange({ value: e.target.value })} />
    <datalist id={suggestionId}>{suggestions.map((value) => <option key={value} value={value} />)}</datalist></>;
}
