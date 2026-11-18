import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";
import type { PurchaseOrder } from "@/lib/po";

export type PoStatus = Tables<"po_status">;
export type PoComment = Tables<"po_comments">;

export const CHECKS = [
  { key: "materials_received", label: "Materials received" },
  { key: "invoice_submitted", label: "Invoice submitted" },
  { key: "grn_closed", label: "GRN closed" },
] as const;
export type CheckKey = (typeof CHECKS)[number]["key"];

export async function listStatuses(): Promise<Map<string, PoStatus>> {
  const map = new Map<string, PoStatus>();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.from("po_status").select("*").order("purchase_order_id").range(offset, offset + 999);
    if (error) throw new Error(error.message);
    for (const s of data ?? []) map.set(s.purchase_order_id, s);
    if (!data || data.length < 1000) return map;
  }
}

export async function setCheck(poId: string, key: CheckKey, value: boolean, current: PoStatus | undefined, by: string) {
  const row: TablesInsert<"po_status"> = {
    purchase_order_id: poId,
    materials_received: current?.materials_received ?? false,
    invoice_submitted: current?.invoice_submitted ?? false,
    grn_closed: current?.grn_closed ?? false,
    updated_by: by.trim() || null,
  };
  row[key] = value;
  const { error } = await supabase.from("po_status").upsert(row, { onConflict: "purchase_order_id" });
  if (error) throw new Error(`Could not save the status: ${error.message}`);
}

export async function listComments(poId: string): Promise<PoComment[]> {
  const { data, error } = await supabase.from("po_comments").select("*").eq("purchase_order_id", poId).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function addComment(poId: string, body: string, author: string) {
  const text = body.trim();
  if (!text) throw new Error("Please type a description first.");
  if (text.length > 2000) throw new Error("Description must be 2000 characters or fewer.");
  const { error } = await supabase.from("po_comments").insert({ purchase_order_id: poId, body: text, author: author.trim() || null });
  if (error) throw new Error(`Could not save the description: ${error.message}`);
}

export type StatusGroups = { all: PurchaseOrder[]; pending: PurchaseOrder[]; materials_received: PurchaseOrder[]; invoice_submitted: PurchaseOrder[]; grn_closed: PurchaseOrder[] };

/** A PO is listed under every step it has ticked; with nothing ticked it is Pending. */
export function groupByStatus(pos: PurchaseOrder[], statuses: Map<string, PoStatus>): StatusGroups {
  const g: StatusGroups = { all: pos, pending: [], materials_received: [], invoice_submitted: [], grn_closed: [] };
  for (const po of pos) {
    const s = statuses.get(po.id);
    const ticked = CHECKS.filter((c) => s?.[c.key]);
    if (!ticked.length) g.pending.push(po);
    for (const c of ticked) g[c.key].push(po);
  }
  return g;
}
