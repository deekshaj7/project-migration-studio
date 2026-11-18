import { describe, expect, it } from "vitest";
import { runSearch, searchSuggestions, totalsByCurrency } from "@/lib/search";
import type { PurchaseOrder } from "@/lib/po";

const base = { part_description: null, quantity: null, unit_price: null, notes: null, pdf_path: null, original_filename: null, created_at: "", part_number: null, hsn_code: null, currency: "INR" };
const item = (id: string, part: string, hsn: string) => ({ id, part_number: part, hsn_code: hsn, part_description: null, line_no: 1 });
const rows = [
  { ...base, id: "1", po_number: "PO-100", po_date: "2026-11-05", supplier_name: "Supplier A", project_code: "P1", raised_by: "Deeksha", on_behalf_of: "Rajesh", uploaded_by: "Kiran", total_price: 100, po_line_items: [item("a", "ABC123", "8481")] },
  { ...base, id: "2", po_number: "PO-200", po_date: "2025-11-01", supplier_name: "Bolt Co", project_code: "P2", raised_by: "Asha", on_behalf_of: "Rajesh", uploaded_by: "Deeksha J", total_price: 50, currency: "USD", po_line_items: [item("b", "abc123", "7318"), item("c", "SCR-9", "7318")] },
  { ...base, id: "3", po_number: "PO-300", po_date: "2026-11-20", supplier_name: "Supplier A", project_code: "P1", raised_by: null, on_behalf_of: null, uploaded_by: "Deeksha", total_price: 30, po_line_items: [] },
] as unknown as PurchaseOrder[];
const ids = (r: { pos: PurchaseOrder[] }) => r.pos.map((x) => x.id);

describe("universal PO search", () => {
  it("normal search finds partial part numbers without choosing a filter", () => {
    expect(ids(runSearch(rows, [], "abC"))).toEqual(["1", "2"]);
  });
  it("normal search finds supplier prefixes", () => {
    expect(ids(runSearch(rows, [], "suppl"))).toEqual(["1", "3"]);
  });
  it("normal search finds PO number prefixes", () => {
    expect(ids(runSearch(rows, [], "PO-2"))).toEqual(["2"]);
  });
  it("normal search combines with applied filters", () => {
    expect(ids(runSearch(rows, [{ field: "year", value: "2026" }], "abc"))).toEqual(["1"]);
  });
  it("suggestions contain available partial values, deduplicated ignoring case", () => {
    expect(searchSuggestions(rows, "abc", "part_number").map((s) => s.value)).toEqual(["ABC123"]);
    expect(searchSuggestions(rows, "suppl").map((s) => s.value)).toEqual(["Supplier A"]);
    expect(searchSuggestions(rows, "PO-2").map((s) => s.value)).toEqual(["PO-200"]);
    expect(searchSuggestions(rows, "not-present")).toEqual([]);
  });
  it("part number returns every PO containing it, with only matching lines", () => {
    const r = runSearch(rows, [{ field: "part_number", value: "abc123" }]);
    expect(ids(r)).toEqual(["1", "2"]);
    expect(r.items.map((h) => h.item.id)).toEqual(["a", "b"]);
  });
  it("month + year distinguishes November 2025 from November 2026", () => {
    expect(ids(runSearch(rows, [{ field: "month", value: "11", value2: "2026" }]))).toEqual(["1", "3"]);
    expect(ids(runSearch(rows, [{ field: "month", value: "11", value2: "2025" }]))).toEqual(["2"]);
  });
  it("combined conditions must all match", () => {
    expect(ids(runSearch(rows, [
      { field: "month", value: "11", value2: "2026" }, { field: "raised_by", value: "deeksha" }, { field: "supplier", value: "supplier a" },
    ]))).toEqual(["1"]);
  });
  it("date range is inclusive", () => expect(ids(runSearch(rows, [{ field: "date_range", value: "2026-11-05", value2: "2026-11-20" }]))).toEqual(["1", "3"]));
  it("blank conditions are ignored", () => expect(ids(runSearch(rows, [{ field: "supplier", value: "  " }]))).toEqual(["1", "2", "3"]));
  it("totals are kept per currency", () => expect(totalsByCurrency(rows)).toEqual([["INR", 130], ["USD", 50]]));
  it("Raised By is independent of the portal uploader", () => expect(ids(runSearch(rows, [{ field: "raised_by", value: "Deeksha" }]))).toEqual(["1"]));
  it("On Behalf Of independently finds Rajesh's POs", () => expect(ids(runSearch(rows, [{ field: "on_behalf_of", value: "Rajesh" }]))).toEqual(["1", "2"]));
  it("combined part conditions must match the same line", () => expect(ids(runSearch(rows, [{ field: "part_number", value: "ABC123" }, { field: "hsn", value: "7318" }]))).toEqual(["2"]));
});
