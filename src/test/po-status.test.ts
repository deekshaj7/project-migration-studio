import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { groupByStatus, type PoStatus } from "@/lib/status";
import { poSuggestions } from "@/lib/search";
import type { PurchaseOrder } from "@/lib/po";

const po = (id: string, extra: Partial<PurchaseOrder> = {}) =>
  ({ id, po_number: `PO-${id}`, supplier_name: "Supplier", project_code: "P", raised_by: "Deeksha", on_behalf_of: "Rajesh", po_line_items: [], ...extra }) as unknown as PurchaseOrder;
const st = (id: string, m: boolean, i: boolean, g: boolean) =>
  [id, { purchase_order_id: id, materials_received: m, invoice_submitted: i, grn_closed: g }] as [string, PoStatus];

describe("Invoices / PO status sections", () => {
  const pos = [po("1"), po("2"), po("3"), po("4"), po("5")];
  const statuses = new Map([st("2", true, false, false), st("3", true, true, false), st("4", false, false, true), st("5", false, false, false)]);
  const g = groupByStatus(pos, statuses);
  const ids = (list: PurchaseOrder[]) => list.map((p) => p.id);

  it("POs with nothing marked are Pending (including a saved all-unticked status)", () => {
    expect(ids(g.pending)).toEqual(["1", "5"]);
  });
  it("Materials received lists every PO with that box ticked", () => {
    expect(ids(g.materials_received)).toEqual(["2", "3"]);
  });
  it("Invoice submitted lists every PO with that box ticked", () => {
    expect(ids(g.invoice_submitted)).toEqual(["3"]);
  });
  it("GRN closed lists every PO with that box ticked", () => {
    expect(ids(g.grn_closed)).toEqual(["4"]);
  });
});

describe("search suggestions open a specific PO", () => {
  const rows = [
    po("1", { po_line_items: [{ id: "a", line_no: 1, part_number: "ABC-100", part_description: "Bolt", hsn_code: "7318" }] } as never),
    po("2", { po_line_items: [{ id: "b", line_no: 1, part_number: "ABC-100", part_description: "Nut", hsn_code: "7318" }] } as never),
    po("3", { supplier_name: "XABC Traders" }),
  ];
  it("the same part number in two POs gives one suggestion per PO, starting-with matches first", () => {
    const s = poSuggestions(rows, "abc");
    expect(s.map((x) => [x.value, x.po.id])).toEqual([["ABC-100", "1"], ["ABC-100", "2"], ["XABC Traders", "3"]]);
  });
  it("matches HSN codes and carries who raised the PO", () => {
    const s = poSuggestions(rows, "731");
    expect(s.map((x) => x.po.id)).toEqual(["1", "2"]);
    expect(s[0]?.po.raised_by).toBe("Deeksha");
  });
});
