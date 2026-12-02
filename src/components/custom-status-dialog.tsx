import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { addCustomStatus } from '@/lib/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
export function CustomStatusDialog({onCreated}:{onCreated?:(id:string)=>void}={}) {
  const [open,setOpen]=useState(false),[name,setName]=useState(''),[description,setDescription]=useState('');const qc=useQueryClient();
  const save=useMutation({mutationFn:()=>addCustomStatus(name,description),onSuccess:async(row)=>{await qc.invalidateQueries({queryKey:['custom-statuses']});onCreated?.(row.id);setOpen(false);setName('');setDescription('');toast.success('Custom status saved');},onError:e=>toast.error(e.message)});
  return <><Button type="button" variant="outline" size="sm" onClick={()=>setOpen(true)}><Plus /> New custom status</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Add Custom Status</DialogTitle></DialogHeader><form onClickCapture={e=>e.stopPropagation()} className="space-y-4" onSubmit={e=>{e.preventDefault();e.stopPropagation();save.mutate();}}><label className="block text-sm">Status name<input aria-label="Status name" className="field mt-1" maxLength={100} required value={name} onChange={e=>setName(e.target.value)} /></label><label className="block text-sm">Status description<textarea aria-label="Status description" className="field mt-1" maxLength={1000} value={description} onChange={e=>setDescription(e.target.value)} /></label><Button type="submit" disabled={save.isPending}>{save.isPending?'Saving…':'Save custom status'}</Button></form></DialogContent></Dialog></>;
}
