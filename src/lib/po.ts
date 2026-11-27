import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";

export type LineItem = Tables<"po_line_items">;
export type PurchaseOrder = Tables<"purchase_orders"> & { po_line_items?: LineItem[]; workflow_status?: string; pending_action?: string; invoice_number?: string; workflow_updated_at?: string; receipt_type?: string; received_quantity?: number | null; total_quantity?: number | null; responsible_person?: string };
export type PurchaseOrderInsert = TablesInsert<"purchase_orders">;

/* ---------- Database ---------- */

export async function listPurchaseOrders(): Promise<PurchaseOrder[]> {
  const rows: PurchaseOrder[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from("purchase_orders").select("*, po_line_items(*)")
      .order("created_at", { ascending: false }).order("id").range(offset, offset + 499);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 500) return rows;
  }
}

export async function getPurchaseOrder(id: string): Promise<PurchaseOrder | null> {
  const { data, error } = await supabase
    .from("purchase_orders")
    .select("*, po_line_items(*)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function createPurchaseOrder(values: PurchaseOrderInsert, file: File | null) {
  let uploaded: { path: string; name: string } | null = null;
  if (file) uploaded = await fileStorage.upload(file);
  const { data, error } = await supabase
    .from("purchase_orders")
    .insert({ ...values, pdf_path: uploaded?.path ?? null, original_filename: uploaded?.name ?? null })
    .select()
    .single();
  if (error) {
    if (uploaded) await fileStorage.remove(uploaded.path).catch(() => {});
    throw new Error(`Could not save the purchase order: ${error.message}`);
  }
  return data;
}

export type DraftLineItem = {
  part_number: string; part_description: string; hsn_code: string; unit: string; other_details: string;
  quantity: string; unit_price: string; total_price: string;
};
export type DraftPO = {
  po_number: string; po_date: string; supplier_name: string; project_code: string;
  raised_by: string; on_behalf_of: string; uploaded_by: string; total_price: string; notes: string;
  review_fields?: string[];
  currency: string; supplier_details: string; project_name?: string;
};

/** Uploads the PDF, then saves the PO and its line items in one database transaction. */
export async function saveExtractedPurchaseOrder(po: DraftPO, items: DraftLineItem[], file: File) {
  const uploaded = await fileStorage.upload(file);
  const { data, error } = await supabase.rpc("create_po_with_items", {
    po: { ...po, pdf_path: uploaded.path, original_filename: uploaded.name },
    items,
  });
  if (error) {
    await fileStorage.remove(uploaded.path).catch(() => {});
    throw new Error(`Could not save the purchase order: ${error.message}`);
  }
  return data as string;
}

/* ---------- Search ---------- */

const MONTHS = ["january","february","march","april","may","june","july","august","september","october","november","december"];

export function itemCount(po: PurchaseOrder) {
  return po.po_line_items?.length || (po.part_number || po.part_description ? 1 : 0);
}

export async function findPurchaseOrderByNumber(poNumber: string) {
  const { data, error } = await supabase
    .from("purchase_orders")
    .select("id, po_number, supplier_name, created_at")
    .ilike("po_number", poNumber.trim().replace(/[%_\\]/g, (c) => "\\" + c))
    .limit(1);
  if (error) throw new Error(`Could not check for duplicates: ${error.message}`);
  return data?.[0] ?? null;
}

/* ---------- File storage (kept separate so OneDrive can replace it later) ---------- */

const BUCKET = "po-documents";

export const fileStorage = {
  async upload(file: File) {
    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${crypto.randomUUID()}/${safe}`;
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: "application/pdf", upsert: false });
    if (error) throw new Error(`PDF upload failed: ${error.message}`);
    return { path, name: file.name };
  },
  async remove(path: string) {
    const { error } = await supabase.storage.from(BUCKET).remove([path]);
    if (error) throw new Error(error.message);
  },
  async signedUrl(path: string, downloadName?: string) {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, 300, downloadName ? { download: downloadName } : undefined);
    if (error || !data) throw new Error(`Could not access the PDF: ${error?.message ?? "unknown error"}`);
    return data.signedUrl;
  },
  async blob(path: string) {
    const response = await fetch(await fileStorage.signedUrl(path));
    if (!response.ok) throw new Error("Could not retrieve the PDF. Please try again.");
    const bytes = await response.arrayBuffer();
    const signature = new TextDecoder().decode(bytes.slice(0, 1024));
    if (!signature.includes("%PDF-")) throw new Error("The stored document is not a valid PDF.");
    return new Blob([bytes], { type: "application/pdf" });
  },
};

export async function openPdf(path: string) {
  const win = window.open("", "_blank");
  try {
    const url = await fileStorage.signedUrl(path);
    if (win) win.location.href = url;
    else window.location.href = url;
  } catch (e) {
    win?.close();
    throw e;
  }
}

export async function downloadPdf(path: string, name: string) {
  const url = URL.createObjectURL(await fileStorage.blob(path));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ---------- Formatting ---------- */

export const fmtMoney = (n: number | null) =>
  n == null ? "—" : n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtDateTime = (d: string | null) =>
  d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
export const MONTH_LABELS = MONTHS.map((m) => m.charAt(0).toUpperCase() + m.slice(1));
export const fmtDate = (d: string | null) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
