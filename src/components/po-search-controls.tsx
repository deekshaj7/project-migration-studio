import { useEffect, useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { MONTH_LABELS, fmtDate, type PurchaseOrder } from "@/lib/po";
import { describeConditions, FIELDS, isActive, poSuggestions, runSearch, searchSuggestions, type Condition, type Field } from "@/lib/search";
import { Button } from "@/components/ui/button";

const blank = (field: Field = "po_number"): Condition => ({ field, value: "", value2: "" });

/** Shared state for the universal search box and the combined filters. */
export function usePoSearch(data: PurchaseOrder[], storageKey = "po-search") {
  const [query, setQuery] = useState("");
  const [applied, setApplied] = useState<Condition[]>([]);
  const [restored, setRestored] = useState(false);
  useEffect(() => { try { const saved = sessionStorage.getItem(storageKey); if (saved) { const state = JSON.parse(saved); if (typeof state.query === 'string') setQuery(state.query); if (Array.isArray(state.applied)) setApplied(state.applied.filter((c: Condition) => FIELDS.some(f => f.value === c.field) && typeof c.value === 'string')); } } catch {} setRestored(true); }, [storageKey]);
  useEffect(() => { if(restored) sessionStorage.setItem(storageKey,JSON.stringify({query,applied})); },[query,applied,restored,storageKey]);
  const result = useMemo(() => runSearch(data, applied, query), [data, applied, query]);
  const summary = [...(query.trim() ? [`Search: ${query.trim()}`] : []), ...describeConditions(applied, MONTH_LABELS)];
  return { data, restored, query, setQuery, applied, setApplied, result, summary };
}
export type PoSearch = ReturnType<typeof usePoSearch>;

/** Search box with per-PO suggestions plus the AND filter builder. `onPick` runs when a suggestion is chosen. */
export function PoSearchControls({ search, onPick }: { search: PoSearch; onPick: (po: PurchaseOrder) => void }) {
  const { data, query, setQuery, applied, setApplied } = search;
  const [conds, setConds] = useState<Condition[]>([blank()]);
  const [open, setOpen] = useState(false);
  useEffect(() => { if(search.restored) setConds(applied.length ? applied : [blank()]); }, [search.restored, applied]);
  const years = useMemo(() => [...new Set(data.map((r) => r.po_date?.slice(0, 4)).filter(Boolean) as string[])].sort().reverse(), [data]);
  const suggestions = useMemo(() => poSuggestions(runSearch(data, applied).pos, query), [data, applied, query]);

  const update = (i: number, patch: Partial<Condition>) => setConds(conds.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const clear = () => { setConds([blank()]); setApplied([]); setQuery(""); setOpen(false); };
  const focusInput = () => document.getElementById("normal-search")?.focus();

  return (
    <div className="space-y-4">
      <div className="relative no-print" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
        <label htmlFor="normal-search" className="mb-2 block text-sm font-medium text-heading">Search</label>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <input id="normal-search" type="search" className="field pl-10" placeholder="Type part no., description, supplier, HSN, PO no., name…" value={query}
              role="combobox" aria-autocomplete="list" aria-expanded={open && !!query.trim()} aria-controls="search-suggestions" autoComplete="off"
              onFocus={() => setOpen(true)}
              onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
              onKeyDown={(e) => {
                if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); setOpen(false); }
                if (e.key === "ArrowDown") { e.preventDefault(); document.getElementById("search-suggestion-0")?.focus(); }
              }} />
          </div>
          {query && <Button variant="outline" size="icon" aria-label="Clear search" onClick={() => { setQuery(""); setOpen(false); }}><X className="h-4 w-4" /></Button>}
        </div>
        {open && query.trim() && (
          <ul id="search-suggestions" role="listbox" aria-label="Matching purchase orders" className="suggestion-list">
            {suggestions.map((s, i) => (
              <li key={`${s.po.id}:${s.field}:${s.value}`} role="presentation">
                <Button variant="ghost" id={`search-suggestion-${i}`} type="button" role="option" aria-selected={false} className="suggestion-item h-auto whitespace-normal flex-col items-stretch"
                  onClick={() => { setOpen(false); onPick(s.po); }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") { setOpen(false); focusInput(); }
                    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                      e.preventDefault();
                      const next = i + (e.key === "ArrowDown" ? 1 : -1);
                      if (next < 0) focusInput(); else document.getElementById(`search-suggestion-${next}`)?.focus();
                    }
                  }}>
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0 break-words font-medium text-heading">{s.value}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{s.label}</span>
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    PO {s.po.po_number} · {s.po.supplier_name} · {fmtDate(s.po.po_date)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Raised by {s.po.raised_by || "—"} · On behalf of {s.po.on_behalf_of || "—"}
                  </span>
                </Button>
              </li>
            ))}
            {!suggestions.length && <li className="p-3 text-sm text-muted-foreground">No matching values</li>}
          </ul>
        )}
      </div>

      <form className="card-panel space-y-3 no-print" onSubmit={(e) => { e.preventDefault(); setApplied(conds.filter(isActive)); }}>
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
  if(c.field === "amount_range") return <div className="flex flex-1 gap-2"><input aria-label="Minimum amount" className="field" type="number" min="0" step="any" placeholder="Minimum amount" value={c.value} onChange={e=>onChange({value:e.target.value})} /><input aria-label="Maximum amount" className="field" type="number" min="0" step="any" placeholder="Maximum amount" value={c.value2||''} onChange={e=>onChange({value2:e.target.value})} /></div>;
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
