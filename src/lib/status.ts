import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";
import { fileStorage, type PurchaseOrder } from "@/lib/po";
import { currentStage, stageLabel, pendingAction, type CustomStatus } from "@/lib/workflow";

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
  const rows: PoComment[]=[];
  for(let offset=0;;offset+=500){const {data,error}=await supabase.from('po_comments').select('*').eq('purchase_order_id',poId).order('created_at',{ascending:false}).order('id').range(offset,offset+499);if(error)throw new Error(error.message);rows.push(...data||[]);if(!data||data.length<500)return rows;}
}

export async function addComment(poId: string, body: string, author: string) {
  const text = body.trim();
  if (!text) throw new Error("Please type a description first.");
  if (text.length > 2000) throw new Error("Description must be 2000 characters or fewer.");
  const { error } = await supabase.from("po_comments").insert({ purchase_order_id: poId, body: text, author: author.trim() || null });
  if (error) throw new Error(`Could not save the description: ${error.message}`);
}

export type StatusGroups = { all: PurchaseOrder[]; pending: PurchaseOrder[]; materials_received: PurchaseOrder[]; invoice_submitted: PurchaseOrder[]; grn_closed: PurchaseOrder[] };

/** Exclusive current stages; old group keys remain compatible with existing callers. */
export function groupByStatus(pos: PurchaseOrder[], statuses: Map<string, PoStatus>): StatusGroups {
  const g: StatusGroups = { all: pos, pending: [], materials_received: [], invoice_submitted: [], grn_closed: [] };
  for (const po of pos) {
    const stage = currentStage(statuses.get(po.id));
    if(stage==='material_pending') g.pending.push(po);
    if(stage==='invoice_pending') g.materials_received.push(po);
    if(stage==='grn_pending') g.invoice_submitted.push(po);
    if(stage==='completed') g.grn_closed.push(po);
  }
  return g;
}
export async function listCustomStatuses(): Promise<CustomStatus[]> {
  const rows: CustomStatus[]=[];
  for(let offset=0;;offset+=500) {
    const {data,error}=await supabase.from('po_custom_statuses').select('*').order('name').order('id').range(offset,offset+499);
    if(error) throw new Error(error.message);
    rows.push(...data || []); if(!data || data.length<500) return rows;
  }
}
export async function addCustomStatus(name: string, description: string) {
  if(!name.trim()) throw new Error('Enter a status name.');
  const {data,error}=await supabase.from('po_custom_statuses').insert({name:name.trim(),description:description.trim()}).select().single();
  if(error) throw new Error(error.code==='23505'?'This status already exists.':error.message);
  return data;
}
export async function listHistory(poId: string) {
  const rows: Tables<'po_status_history'>[]=[];
  for(let offset=0;;offset+=500) {
    const {data,error}=await supabase.from('po_status_history').select('*').eq('purchase_order_id',poId).order('created_at').order('id').range(offset,offset+499);
    if(error) throw new Error(error.message);
    rows.push(...data || []); if(!data || data.length<500) return rows;
  }
}
export async function updateWorkflow(poId: string, version: number, values: Record<string, string|number|null>, invoiceFile: File|null) {
  let uploaded: {path:string;name:string}|null=null;
  if(invoiceFile) {
    if(invoiceFile.size>15*1024*1024 || invoiceFile.type!=='application/pdf') throw new Error('Invoice must be a PDF under 15 MB.');
    if(!(await invoiceFile.slice(0,1024).text()).includes('%PDF-')) throw new Error('Choose a valid PDF invoice.');
    uploaded=await fileStorage.upload(invoiceFile);
  }
  const {error}=await supabase.rpc('update_po_workflow',{p_po_id:poId,p_expected_version:version,p_update:{...values,...(uploaded?{invoice_pdf_path:uploaded.path,invoice_filename:uploaded.name}:{})}});
  if(error) { if(uploaded) await fileStorage.remove(uploaded.path).catch(()=>{}); throw new Error(error.message); }
}
export function enrichOrders(pos: PurchaseOrder[], statuses: Map<string,PoStatus>, customs: CustomStatus[]): PurchaseOrder[] {
  return pos.map(po=>{const s=statuses.get(po.id);return {...po,workflow_status:stageLabel(s,customs),pending_action:pendingAction(s),invoice_number:s?.invoice_number||'',workflow_updated_at:s?.updated_at||po.created_at,receipt_type:s?.receipt_type||'none',received_quantity:s?.received_quantity??null,total_quantity:s?.total_quantity??null,responsible_person:s?.updated_by||po.raised_by||''};});
}
export async function correctStatus(poId: string, version: number, v: { stage: string; customId: string|null; invoice: string; by: string; remark: string }) {
  if(!v.by.trim()) throw new Error('Enter your name.');
  if(v.stage==='custom'&&!v.customId) throw new Error('Choose or add a custom status.');
  const {error}=await supabase.rpc('correct_po_status',{p_po_id:poId,p_expected_version:version,p_stage:v.stage,p_custom_status_id:v.customId as string,p_invoice_number:v.invoice,p_updated_by:v.by,p_remark:v.remark});
  if(error) throw new Error(error.message);
}
