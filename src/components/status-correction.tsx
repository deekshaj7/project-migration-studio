import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Pencil } from 'lucide-react';
import type { PurchaseOrder } from '@/lib/po';
import { correctStatus } from '@/lib/status';
import { currentStage, STAGES, type CustomStatus, type WorkflowStatus } from '@/lib/workflow';
import { Button } from '@/components/ui/button';
import { CustomStatusDialog } from '@/components/custom-status-dialog';

/** Edit status: set any predefined or custom status, including moving a completed PO back to pending. */
export function StatusCorrection({ po, status, customs }: { po: PurchaseOrder; status: WorkflowStatus | undefined; customs: CustomStatus[] }) {
  const qc = useQueryClient();
  const now = currentStage(status);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(now === 'custom' ? `custom:${status?.custom_status_id}` : now);
  const [invoice, setInvoice] = useState(status?.invoice_number || ''), [name, setName] = useState(''), [remark, setRemark] = useState('');
  const stage = choice.startsWith('custom:') ? 'custom' : choice;
  const needsInvoice = (stage === 'grn_pending' || stage === 'completed') && !status?.invoice_number;
  const save = useMutation({
    mutationFn: () => {
      if (needsInvoice && !invoice.trim()) throw new Error('Enter the invoice number.');
      return correctStatus(po.id, status?.version || 0, { stage, customId: stage === 'custom' ? choice.slice(7) : null, invoice, by: name, remark });
    },
    onSuccess: async () => { await Promise.all([qc.invalidateQueries({ queryKey: ['po-status'] }), qc.invalidateQueries({ queryKey: ['po-history', po.id] })]); setOpen(false); toast.success('Status updated'); },
    onError: e => toast.error(e.message),
  });
  if (!open) return <div className="no-print"><Button variant="outline" onClick={() => setOpen(true)}><Pencil /> Edit status</Button></div>;
  return <form className="space-y-4 rounded-md border border-border p-4 no-print" onSubmit={e => { e.preventDefault(); save.mutate(); }}>
    <h3 className="font-semibold text-heading">Edit status</h3>
    <p className="text-sm text-muted-foreground">Correct the current status, for example move a completed PO back to pending.</p>
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <label className="block text-sm">Status<select aria-label="Corrected status" className="field mt-1" value={choice} onChange={e => setChoice(e.target.value)}>
        {STAGES.filter(s => s.key !== 'custom').map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
        {customs.some(c => c.active) && <optgroup label="Others">{customs.filter(c => c.active).map(c => <option key={c.id} value={`custom:${c.id}`}>{c.name}</option>)}</optgroup>}
      </select></label>
      <CustomStatusDialog onCreated={id => setChoice(`custom:${id}`)} />
    </div>
    {needsInvoice && <label className="block text-sm">Invoice number *<input aria-label="Correction invoice number" className="field mt-1" maxLength={120} value={invoice} onChange={e => setInvoice(e.target.value)} /></label>}
    <label className="block text-sm">Your name *<input aria-label="Corrected by" className="field mt-1" required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>
    <label className="block text-sm">Reason / remark<textarea aria-label="Correction remark" className="field mt-1" maxLength={2000} value={remark} onChange={e => setRemark(e.target.value)} /></label>
    <div className="flex gap-2"><Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save status'}</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
  </form>;
}
