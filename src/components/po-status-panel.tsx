import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { MessageSquare, Clock } from 'lucide-react';
import { fmtDate, fmtDateTime, type PurchaseOrder } from '@/lib/po';
import { addComment, listComments, listStatuses, listCustomStatuses, listHistory } from '@/lib/status';
import { pendingAction, stageLabel } from '@/lib/workflow';
import { Button } from '@/components/ui/button';
import { WorkflowEditor } from '@/components/workflow-editor';
import { StatusCorrection } from '@/components/status-correction';
import { PoDocumentActions } from '@/components/po-document-actions';
export function PoStatusPanel({ po, showPoLink = true }: { po: PurchaseOrder; showPoLink?: boolean }) {
  const qc = useQueryClient();
  const { data: statuses, error: statusError } = useQuery({ queryKey: ['po-status'], queryFn: listStatuses });
  const { data: customs = [] } = useQuery({ queryKey: ['custom-statuses'], queryFn: listCustomStatuses });
  const { data: comments = [], isLoading: loadingComments, error: commentsError } = useQuery({ queryKey: ['po-comments', po.id], queryFn: () => listComments(po.id) });
  const { data: history = [], error: historyError } = useQuery({ queryKey: ['po-history', po.id], queryFn: () => listHistory(po.id), enabled: !showPoLink });
  const status = statuses?.get(po.id); const [name,setName]=useState(''),[text,setText]=useState('');
  const comment=useMutation({mutationFn:()=>addComment(po.id,text,name),onSuccess:async()=>{setText('');await qc.invalidateQueries({queryKey:['po-comments',po.id]});toast.success('Description saved');},onError:e=>toast.error(e.message)});
  return <section className="space-y-6 border-t border-border pt-5" aria-label={`Status of PO ${po.po_number}`}>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold text-heading">PO {po.po_number}</h2><p className="text-sm text-muted-foreground">{po.supplier_name} · {fmtDate(po.po_date)} · {po.project_code}</p><p className="mt-1 text-sm">Raised by <strong>{po.raised_by||'—'}</strong> · On behalf of <strong>{po.on_behalf_of||'—'}</strong></p></div>{showPoLink&&<Link to="/po/$id" params={{id:po.id}} className="btn btn-outline btn-sm">View full PO</Link>}</div>
    {statusError&&<p role="alert" className="text-destructive">{statusError.message}</p>}
    <div className="border-l-4 border-primary pl-4"><span className="status-chip status-chip-done">{stageLabel(status,customs)}</span><p className="mt-2 text-sm text-heading">{pendingAction(status)}</p>{status?.receipt_type==='partial'&&<p className="mt-1 text-sm">Received: {status.received_quantity} / {status.total_quantity} {status.receipt_unit||'units'} · Balance: {(status.total_quantity||0)-(status.received_quantity||0)}</p>}{status?.receipt_date&&<p className="text-xs text-muted-foreground">Receipt date: {fmtDate(status.receipt_date)}</p>}{status?.invoice_number&&<p className="mt-1 text-sm">Invoice {status.invoice_number} · {fmtDate(status.invoice_date)}</p>}<p className="mt-2 text-xs text-muted-foreground">Last updated: {fmtDateTime(status?.updated_at||po.created_at)}{status?.updated_by?` · ${status.updated_by}`:''}</p></div>
    {status?.invoice_pdf_path&&<div><h3 className="mb-2 font-semibold">Invoice document</h3><PoDocumentActions po={{...po,pdf_path:status.invoice_pdf_path,original_filename:status.invoice_filename}} /></div>}
    {statuses&&<WorkflowEditor key={`${po.id}:${status?.version||0}`} po={po} status={status} customs={customs} />}
    {statuses&&<StatusCorrection key={`fix:${po.id}:${status?.version||0}`} po={po} status={status} customs={customs} />}
    {!showPoLink&&<div><h3 className="mb-3 font-semibold text-heading">Activity timeline</h3>{historyError&&<p className="text-destructive">{historyError.message}</p>}<ol className="space-y-0 border-l border-border ml-2">{history.map(h=><li key={h.id} className="relative pb-5 pl-5"><Clock className="absolute -left-2 top-1 h-4 w-4 bg-background text-primary" /><p className="text-sm font-semibold text-heading">{h.event_name}</p><p className="text-xs text-muted-foreground">{fmtDateTime(h.created_at)} · {h.actor||'Not recorded'}</p>{h.previous_stage&&<p className="text-xs text-muted-foreground">{h.previous_stage.replaceAll('_',' ')} → {h.current_stage.replaceAll('_',' ')}</p>}{h.remark&&<p className="mt-1 whitespace-pre-wrap text-sm">{h.remark}</p>}{h.snapshot&&typeof h.snapshot==='object'&&!Array.isArray(h.snapshot)&&h.snapshot['received_quantity']!=null&&<p className="text-xs text-muted-foreground">Received {String(h.snapshot['received_quantity'])} / {String(h.snapshot['total_quantity']||'—')} {String(h.snapshot['receipt_unit']||'units')}</p>}</li>)}</ol></div>}
    <div className="space-y-3"><h3 className="font-semibold text-heading">Description</h3><form className="space-y-2 no-print" onSubmit={e=>{e.preventDefault();comment.mutate();}}><input className="field" placeholder="Your name (optional)" aria-label="Your name" maxLength={120} value={name} onChange={e=>setName(e.target.value)} /><textarea className="field min-h-24" placeholder="Invoice details, GRN updates, delays…" aria-label="Description" maxLength={2000} value={text} onChange={e=>setText(e.target.value)} /><div className="flex justify-end"><Button type="submit" disabled={comment.isPending||!text.trim()}>Save description</Button></div></form><h4 className="text-sm font-medium text-muted-foreground">Previous comments ({comments.length})</h4>{commentsError&&<p className="text-destructive">{commentsError.message}</p>}{loadingComments?<p>Loading…</p>:comments.length===0?<p className="text-sm text-muted-foreground">No comments yet.</p>:<ul className="space-y-2">{comments.map(c=><li key={c.id} className="rounded-md border border-border bg-muted/40 p-3"><p className="flex items-center gap-2 text-xs text-muted-foreground"><MessageSquare className="h-3.5 w-3.5" />{c.author||'Anonymous'} · {fmtDateTime(c.created_at)}</p><p className="mt-1 whitespace-pre-wrap text-sm text-heading">{c.body}</p></li>)}</ul>}</div>
  </section>;
}
