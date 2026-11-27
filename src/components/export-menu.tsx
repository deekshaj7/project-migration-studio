import { useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { toast } from 'sonner';
import type { SearchResult } from '@/lib/search';
import { exportReport, type ExportFormat } from '@/lib/export';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
export function ExportMenu({result,filters,disabled=false}:{result:SearchResult;filters:string[];disabled?:boolean}) {
  const [busy,setBusy]=useState(false);
  async function save(format:ExportFormat){setBusy(true);try{await exportReport(result,filters,format);toast.success(`Exported ${result.pos.length} PO(s)`);}catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}
  return <div className="flex gap-2 no-print"><DropdownMenu><DropdownMenuTrigger asChild><Button disabled={busy||disabled||!result.pos.length}><Download />{busy?'Exporting…':'Export / Download'}</Button></DropdownMenuTrigger><DropdownMenuContent align="end">{([['xlsx','Excel (.xlsx)'],['csv','CSV (.csv)'],['pdf','PDF (.pdf)'],['docx','Word (.docx)']] as const).map(([f,label])=><DropdownMenuItem key={f} onSelect={()=>void save(f)}>{label}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu><Button variant="outline" size="icon" title="Print current listing" aria-label="Print current listing" onClick={()=>window.print()}><Printer /></Button></div>;
}
