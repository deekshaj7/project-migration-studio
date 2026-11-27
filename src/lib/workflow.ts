import type { PurchaseOrder } from '@/lib/po';
import type { Tables } from '@/integrations/supabase/types';
export type WorkflowStatus = Tables<'po_status'>;
export type CustomStatus = Tables<'po_custom_statuses'>;
export const STAGES = [
  { key: 'material_pending', label: 'Material receipt pending', description: 'PO uploaded. Material receipt pending.' },
  { key: 'invoice_pending', label: 'Invoice submission pending', description: 'Material received. Invoice submission pending.' },
  { key: 'grn_pending', label: 'GRN closure pending', description: 'Invoice submitted. GRN closure pending.' },
  { key: 'completed', label: 'Completed', description: 'GRN closed. PO successfully completed.' },
  { key: 'custom', label: 'Additional statuses', description: 'Additional action pending.' },
] as const;
export type Stage = typeof STAGES[number]['key'];
export function currentStage(s?: Partial<WorkflowStatus>): Stage {
  if (s?.current_stage && STAGES.some(x => x.key === s.current_stage)) return s.current_stage as Stage;
  return s?.grn_closed ? 'completed' : s?.invoice_submitted ? 'grn_pending' : s?.materials_received ? 'invoice_pending' : 'material_pending';
}
export function stageLabel(s?: Partial<WorkflowStatus>, customs: CustomStatus[] = []) {
  return currentStage(s) === 'custom' ? customs.find(c => c.id === s?.custom_status_id)?.name || 'Custom status' : STAGES.find(x => x.key === currentStage(s))?.label || '';
}
export function pendingAction(s?: Partial<WorkflowStatus>) {
  if (s?.remark?.trim()) return s.remark;
  if (s?.receipt_type === 'partial' && currentStage(s) === 'material_pending') {
    const received = s.received_quantity ?? 0, total = s.total_quantity ?? 0;
    return `${received}/${total} ${s.receipt_unit || 'units'} received. Balance ${total - received} pending.`;
  }
  return STAGES.find(x => x.key === currentStage(s))?.description || '';
}
export function receiptDefaults(po: PurchaseOrder) {
  const items = po.po_line_items || [];
  const units = new Set(items.map(i => i.unit?.trim().toLowerCase() || 'units'));
  if (units.size > 1) return { quantity: '', unit: '' };
  return { quantity: String(items.length ? items.reduce((sum, i) => sum + (i.quantity || 0), 0) || '' : po.quantity || ''), unit: items[0]?.unit || 'units' };
}
export function workflowError(stage: Stage, receipt: string, received: string, total: string, name: string, invoice: string) {
  if (!name.trim()) return 'Enter your name.';
  if (receipt === 'partial' && (!Number.isFinite(Number(received)) || !Number.isFinite(Number(total)) || Number(received) <= 0 || Number(total) <= Number(received))) return 'Partial receipt requires received quantity greater than zero and below total quantity.';
  if (['invoice_pending', 'grn_pending', 'completed'].includes(stage) && receipt !== 'full') return 'Fully receive materials before submitting an invoice.';
  if (stage === 'grn_pending' && !invoice.trim()) return 'Enter the invoice number.';
  return '';
}
