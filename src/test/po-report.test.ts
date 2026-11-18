import { describe, expect, it } from "vitest";
import { reportData, reportCsv } from "@/lib/export";
import { runSearch, requiresReview } from "@/lib/search";
import type { PurchaseOrder } from "@/lib/po";

const po = { id: "a", po_number: "PO-1", po_date: "2026-11-13", supplier_name: "Supplier", project_code: "WBS-1", raised_by: "Deeksha", on_behalf_of: "Rajesh", uploaded_by: "Kiran", total_price: 123, currency: "INR", review_fields: [], po_line_items: [{ id: "line", line_no: 1, part_number: "ABC123", quantity: 1, unit_price: 123, total_price: 123 }] } as unknown as PurchaseOrder;
describe("report rules", () => {
  it("exports only all matching November 2026 POs raised by Deeksha, without a visible-row limit", () => {
    const rows = Array.from({ length: 1001 }, (_, i) => ({ ...po, id: String(i), po_number: `PO-${i}` }));
    const result = runSearch([...rows, { ...po, id: "other", raised_by: "Someone else" }], [{ field: "month", value: "11", value2: "2026" }, { field: "raised_by", value: "Deeksha" }]);
    expect(reportData(result).summary).toHaveLength(1001);
    expect(reportData(result).items).toHaveLength(1001);
  });
  it("includes distinct creator, beneficiary and uploader values", () => expect(reportData(runSearch([po], [])).summary[0]?.slice(4, 7)).toEqual(["Deeksha", "Rajesh", "Kiran"]));
  it("CSV includes ABC123 line data for the matching PO", () => expect(reportCsv(runSearch([po], [{ field: "part_number", value: "ABC123" }]))).toContain('"ABC123"'));
  it("missing On Behalf Of requires review without substituting Raised By", () => expect(requiresReview({ ...po, on_behalf_of: null })).toBe(true));
  it("unresolved extraction uncertainty requires review", () => expect(requiresReview({ ...po, review_fields: ["raised_by"] })).toBe(true));
  it("complete confirmed information does not require review", () => expect(requiresReview(po)).toBe(false));
});