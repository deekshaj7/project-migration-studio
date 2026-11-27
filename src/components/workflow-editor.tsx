import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import type { PurchaseOrder } from '@/lib/po';
import { updateWorkflow } from '@/lib/status';
import { currentStage, receiptDefaults, workflowError, type WorkflowStatus, type CustomStatus, type Stage } from '@/lib/workflow';
import { Button } from '@/components/ui/button';
export function WorkflowEditor({po,status,customs}:{po:PurchaseOrder;status:WorkflowStatus|undefined;customs:CustomStatus[]}) {
  const qc=useQueryClient();const stage=currentStage(status);const defaults=receiptDefaults(po);
  const [action,setAction]=useState(''),[name,setName]=useState(''),[remark,setRemark]=useState('');
  const [received,setReceived]=useState(String(status?.received_quantity??'')),[total,setTotal]=useState(String(status?.total_quantity??defaults.quantity)),[unit,setUnit]=useState(status?.receipt_unit||defaults.unit);
  const [date,setDate]=useState(new Date().toISOString().slice(0,10)),[invoice,setInvoice]=useState(status?.invoice_number||''),[file,setFile]=useState<File|null>(null),[custom,setCustom]=useState('');
  const save=useMutation({mutationFn:async()=>{
    const next: Stage=action==='partial'?'material_pending':action==='full'?'invoice_pending':action==='invoice'?'grn_pending':action==='grn'?'completed':'custom';
    const receipt=action==='partial'?'partial':action==='full'?'full':status?.receipt_type||'none';
    const error=workflowError(next,receipt,received,total,name,invoice);if(error)throw new Error(error);
    if(!action)throw new Error('Choose an update.');if(next==='custom'&&!custom)throw new Error('Choose a custom status.');
    return updateWorkflow(po.id,status?.version||0,{current_stage:next,receipt_type:receipt,updated_by:name.trim(),remark:remark.trim()||null,...(action==='partial'||action==='full'?{received_quantity:action==='full'?(total?Number(total):null):Number(received),total_quantity:total?Number(total):null,receipt_unit:unit.trim()||null,receipt_date:date||null}:{}),...(action==='invoice'?{invoice_number:invoice.trim(),invoice_date:date||null}:{}),...(next==='custom'?{custom_status_id:custom}:{custom_status_id:null})},file);
  },onSuccess:async()=>{await Promise.all([qc.invalidateQueries({queryKey:['po-status']}),qc.invalidateQueries({queryKey:['po-history',po.id]})]);setAction('');setRemark('');setFile(null);toast.success('Workflow updated');},onError:e=>toast.error(e.message)});
  return <form className="space-y-4 no-print" onSubmit={e=>{e.preventDefault();save.mutate();}}>
    <h3 className="font-semibold text-heading">Update workflow</h3>
    <label className="block text-sm">Next update<select aria-label="Next update" className="field mt-1" value={action} onChange={e=>{setAction(e.target.value);setFile(null);}}><option value="">Select update</option>{stage==='material_pending'&&<><option value="partial">Partially received</option><option value="full">Fully received</option></>}{stage==='invoice_pending'&&<option value="invoice">Submit invoice</option>}{stage==='grn_pending'&&<option value="grn">Close GRN</option>}{customs.some(c=>c.active)&&<option value="custom">Apply custom status</option>}</select></label>
    {action&&<><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Updated by *<input aria-label="Updated by" className="field mt-1" required maxLength={120} value={name} onChange={e=>setName(e.target.value)} /></label>{(action==='invoice'||action==='partial'||action==='full')&&<label className="text-sm">{action==='invoice'?'Invoice date':'Receipt date'}<input aria-label="Activity date" type="date" className="field mt-1" value={date} onChange={e=>setDate(e.target.value)} /></label>}</div>
    {(action==='partial'||action==='full')&&<div className="grid gap-3 sm:grid-cols-3"><label className="text-sm">Total quantity<input aria-label="Total quantity" className="field mt-1" type="number" min="0.000001" step="any" required={action==='partial'} value={total} onChange={e=>setTotal(e.target.value)} /></label>{action==='partial'&&<label className="text-sm">Received to date<input aria-label="Received quantity" className="field mt-1" type="number" min="0.000001" step="any" required value={received} onChange={e=>setReceived(e.target.value)} /></label>}<label className="text-sm">Unit<input aria-label="Receipt unit" className="field mt-1" maxLength={40} value={unit} onChange={e=>setUnit(e.target.value)} /></label>{action==='partial'&&<p className="sm:col-span-3 text-sm text-muted-foreground">Balance quantity: {Math.max(0,Number(total)-Number(received))} {unit}</p>}</div>}
    {action==='invoice'&&<div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Invoice number *<input aria-label="Invoice number" className="field mt-1" required maxLength={120} value={invoice} onChange={e=>setInvoice(e.target.value)} /></label><label className="text-sm">Invoice PDF (optional)<input aria-label="Invoice PDF" type="file" accept="application/pdf" className="field mt-1" onChange={e=>setFile(e.target.files?.[0]||null)} /></label></div>}
    {action==='custom'&&<label className="block text-sm">Custom status<select aria-label="Custom status" className="field mt-1" required value={custom} onChange={e=>setCustom(e.target.value)}><option value="">Select status</option>{customs.filter(c=>c.active).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>{customs.find(c=>c.id===custom)?.description&&<p className="mt-1 text-xs text-muted-foreground">{customs.find(c=>c.id===custom)?.description}</p>}</label>}
    <label className="block text-sm">Remark / pending action<textarea aria-label="Workflow remark" className="field mt-1" maxLength={2000} value={remark} onChange={e=>setRemark(e.target.value)} /></label><Button type="submit" disabled={save.isPending}><Save /> {save.isPending?'Saving…':'Save workflow update'}</Button></>}
  </form>;
}
