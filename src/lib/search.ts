import type { LineItem, PurchaseOrder } from "@/lib/po";

export type Field =
  | "po_number" | "supplier" | "part_number" | "part_description" | "project" | "raised_by"
  | "on_behalf_of" | "month" | "year" | "date_range" | "hsn" | "amount_range" | "invoice_number" | "status" | "responsible";

export const FIELDS: { value: Field; label: string }[] = [
  { value: "po_number", label: "PO Number" },
  { value: "supplier", label: "Supplier Name" },
  { value: "part_number", label: "Part Number" },
  { value: "part_description", label: "Part Description" },
  { value: "project", label: "Project Code / WBS Code" },
  { value: "raised_by", label: "Raised By" },
  { value: "on_behalf_of", label: "On Behalf Of" },
  { value: "month", label: "PO Raised Month" },
  { value: "year", label: "PO Raised Year" },
  { value: "date_range", label: "PO Raised Date / Range" },
  { value: "hsn", label: "HSN Code" },
  { value: "amount_range", label: "PO Amount Range" },
  { value: "invoice_number", label: "Invoice Number" },
  { value: "status", label: "Current Status" },
  { value: "responsible", label: "Responsible Person" },
];

/** month: value = "MM", value2 = "YYYY" (optional). date_range: value = from, value2 = to (YYYY-MM-DD, either optional). */
export type Condition = { field: Field; value: string; value2?: string };

export const ITEM_FIELDS: Field[] = ["part_number", "part_description", "hsn"];

const has = (v: string | null | undefined, q: string) => !!v && v.toLowerCase().includes(q.trim().toLowerCase());

export function isActive(c: Condition) {
  return c.value.trim() !== "" || (c.value2 ?? "").trim() !== "";
}

function itemMatches(c: Condition, i: LineItem) {
  if (c.field === "part_number") return has(i.part_number, c.value);
  if (c.field === "part_description") return has(i.part_description, c.value);
  if (c.field === "hsn") return has(i.hsn_code, c.value);
  return true;
}

/** Line items of a PO, falling back to the legacy single-part columns for older records. */
export function itemsOf(po: PurchaseOrder): LineItem[] {
  if (po.po_line_items?.length) return [...po.po_line_items].sort((a, b) => a.line_no - b.line_no);
  if (!po.part_number && !po.part_description) return [];
  return [{
    id: `${po.id}-legacy`, purchase_order_id: po.id, line_no: 1, part_number: po.part_number, part_description: po.part_description,
    hsn_code: po.hsn_code, quantity: po.quantity, unit_price: po.unit_price, total_price: po.total_price,
    unit: null, other_details: null, created_at: po.created_at,
  }];
}

function poMatches(c: Condition, po: PurchaseOrder) {
  const d = po.po_date ?? "";
  switch (c.field) {
    case "po_number": return has(po.po_number, c.value);
    case "supplier": return has(po.supplier_name, c.value);
    case "project": return has(po.project_code, c.value) || has(po.project_name, c.value);
    case "invoice_number": return has(po.invoice_number,c.value);
    case "status": return has(po.workflow_status,c.value);
    case "responsible": return has(po.responsible_person||po.raised_by,c.value);
    case "amount_range": return po.total_price != null && (!c.value || po.total_price >= Number(c.value)) && (!c.value2 || po.total_price <= Number(c.value2));
    case "raised_by": return has(po.raised_by, c.value);
    case "on_behalf_of": return has(po.on_behalf_of, c.value);
    case "year": return d.slice(0, 4) === c.value.trim();
    case "month":
      if (c.value && d.slice(5, 7) !== c.value) return false;
      if (c.value2 && d.slice(0, 4) !== c.value2) return false;
      return !!d;
    case "date_range":
      if (!d) return false;
      if (c.value && d < c.value) return false;
      if (c.value2 && d > c.value2) return false;
      return true;
    default: return itemsOf(po).some((i) => itemMatches(c, i));
  }
}

export type SearchResult = {
  pos: PurchaseOrder[];
  /** Matching line items when a part-level condition is used, else every line item of the matching POs. */
  items: { po: PurchaseOrder; item: LineItem }[];
  partSearch: boolean;
};

/** All conditions must match (AND). */
export function runSearch(rows: PurchaseOrder[], conditions: Condition[], query = ""): SearchResult {
  const active = conditions.filter(isActive);
  const itemConds = active.filter((c) => ITEM_FIELDS.includes(c.field));
  const q = query.trim();
  const matchingRows = q ? rows.filter((po) => searchValues(po).some((entry) => has(entry.value, q))) : rows;
  const pos = matchingRows.filter((po) => active.every((c) => poMatches(c, po)) &&
    (!itemConds.length || itemsOf(po).some((i) => itemConds.every((c) => itemMatches(c, i)))));
  const items = pos.flatMap((po) => itemsOf(po).filter((i) => itemConds.every((c) => itemMatches(c, i))).map((item) => ({ po, item })));
  return { pos, items, partSearch: itemConds.length > 0 };
}

export type SearchSuggestion = { field: Field; label: string; value: string };

function searchValues(po: PurchaseOrder): SearchSuggestion[] {
  const values: { field: Field; value: string | null | undefined }[] = [
    { field: "po_number", value: po.po_number }, { field: "supplier", value: po.supplier_name },
    { field: "project", value: po.project_code }, { field: "project", value: po.project_name },
    {field:"invoice_number",value:po.invoice_number},{field:"status",value:po.workflow_status},{field:"responsible",value:po.responsible_person}, { field: "raised_by", value: po.raised_by },
    { field: "on_behalf_of", value: po.on_behalf_of }, { field: "date_range", value: po.po_date },
    ...itemsOf(po).flatMap((item) => [
      { field: "part_number" as const, value: item.part_number },
      { field: "part_description" as const, value: item.part_description },
      { field: "hsn" as const, value: item.hsn_code },
    ]),
  ];
  return values.flatMap(({ field, value }) => value?.trim() ? [{ field, value: value.trim(), label: FIELDS.find((f) => f.value === field)?.label ?? field }] : []);
}

/** Available values only, with case-insensitive partial matching and prefix-first ordering. */
export function searchSuggestions(rows: PurchaseOrder[], query: string, field?: Field): SearchSuggestion[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const unique = new Map<string, SearchSuggestion>();
  for (const po of rows) for (const entry of searchValues(po)) {
    if ((!field || entry.field === field) && has(entry.value, q)) {
      const key = `${entry.field}:${entry.value.toLowerCase()}`;
      if (!unique.has(key)) unique.set(key, entry);
    }
  }
  return [...unique.values()].sort((a, b) =>
    Number(b.value.toLowerCase().startsWith(q)) - Number(a.value.toLowerCase().startsWith(q)) || a.value.localeCompare(b.value));
}

/** Missing core information or unresolved extraction flags require review. */
export function requiresReview(po: PurchaseOrder) {
  return !!po.review_fields?.length || [po.po_number, po.po_date, po.supplier_name, po.project_code,
    po.raised_by, po.on_behalf_of, po.currency].some((value) => !value?.trim()) || po.total_price == null || !itemsOf(po).length;
}

export function describeConditions(conditions: Condition[], monthLabels: string[]) {
  return conditions.filter(isActive).map((c) => {
    const label = FIELDS.find((f) => f.value === c.field)?.label ?? c.field;
    if (c.field === "month") return `${label}: ${[c.value ? monthLabels[Number(c.value) - 1] : "", c.value2 ?? ""].join(" ").trim()}`;
    if (c.field === "date_range" || c.field === "amount_range") return `${label}: ${c.value || "…"} to ${c.value2 || "…"}`;
    return `${label}: ${c.value}`;
  });
}

/** Sum totals per currency so different currencies are never mixed. */
export function totalsByCurrency(pos: PurchaseOrder[]) {
  const m = new Map<string, number>();
  for (const p of pos) {
    if (p.total_price == null) continue;
    const cur = p.currency?.trim().toUpperCase() || "Unspecified";
    m.set(cur, (m.get(cur) ?? 0) + Number(p.total_price));
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export type PoSuggestion = SearchSuggestion & { po: PurchaseOrder };

/** One suggestion per PO and matching value, so choosing one opens exactly that PO. Prefix matches first. */
export function poSuggestions(rows: PurchaseOrder[], query: string, limit = 40): PoSuggestion[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const seen = new Set<string>();
  const out: PoSuggestion[] = [];
  for (const po of rows) for (const entry of searchValues(po)) {
    if (!has(entry.value, q)) continue;
    const key = `${po.id}:${entry.field}:${entry.value.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...entry, po });
  }
  return out.sort((a, b) =>
    Number(b.value.toLowerCase().startsWith(q)) - Number(a.value.toLowerCase().startsWith(q)) ||
    a.value.localeCompare(b.value) || a.po.po_number.localeCompare(b.po.po_number)).slice(0, limit);
}
