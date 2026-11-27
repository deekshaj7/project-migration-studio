import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { fmtDateTime, fmtMoney, listPurchaseOrders, type PurchaseOrder } from '@/lib/po';
import { enrichOrders, listStatuses, listCustomStatuses } from '@/lib/status';
import { currentStage, STAGES } from '@/lib/workflow';
import { PoSearchControls, usePoSearch } from '@/components/po-search-controls';
import { CustomStatusDialog } from '@/components/custom-status-dialog';
import { ExportMenu } from '@/components/export-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
export const Route = createFileRoute('/status')({
  validateSearch: (search: Record<string,unknown>) => ({ tab: typeof search['tab']==='string'?search['tab']:'material_pending' }),
  head:()=>({meta:[{title:'Invoice & PO Workflow — PO Management Portal'},{name:'description',content:'Manage material receipts, invoices, GRN closure and custom PO workflow stages.'},{property:'og:title',content:'Invoice & PO Workflow — PO Management Portal'},{property:'og:description',content:'Current pending actions and audited purchase order workflow.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),component:StatusPage,
});
function StatusPage(){
  const navigate=useNavigate();const {tab}=Route.useSearch();
  const {data=[],isLoading,error}=useQuery({queryKey:['pos'],queryFn:listPurchaseOrders});
  const {data:statuses=new Map(),isLoading:loadingStatuses,error:statusError}=useQuery({queryKey:['po-status'],queryFn:listStatuses});
  const {data:customs=[]}=useQuery({queryKey:['custom-statuses'],queryFn:listCustomStatuses});
  const enriched=useMemo(()=>enrichOrders(data,statuses,customs),[data,statuses,customs]);
  const search=usePoSearch(enriched,'po-status-search');
  const sections=[...STAGES,{key:'partial',label:'Partially received'},{key:'full',label:'Fully received'},{key:'all',label:'All POs'}];
  const active=sections.some(s=>s.key===tab)?tab:'material_pending';
  const matches=(p:PurchaseOrder,key:string)=>key==='all'||(key==='partial'?statuses.get(p.id)?.receipt_type==='partial':key==='full'?statuses.get(p.id)?.receipt_type==='full':currentStage(statuses.get(p.id))===key);
  const visible=search.result.pos.filter(p=>matches(p,active));const ids=new Set(visible.map(p=>p.id));
  const report={...search.result,pos:visible,items:search.result.items.filter(i=>ids.has(i.po.id))};
  const label=sections.find(s=>s.key===active)?.label||'';
  const loading=isLoading||loadingStatuses;
  const open=(p:PurchaseOrder)=>navigate({to:'/po/$id',params:{id:p.id}});
  return <div className="space-y-6"><div className="flex flex-wrap justify-between items-center gap-3"><h1 className="page-title">Invoices / PO Status</h1><CustomStatusDialog /></div><PoSearchControls search={search} onPick={open} />
    {(error||statusError)&&<p role="alert" className="text-destructive">Could not load records: {(error||statusError)?.message}</p>}
    <Tabs value={active} onValueChange={value=>void navigate({to:'/status',search:{tab:value},replace:true})}><TabsList className="h-auto flex-wrap justify-start gap-1">{sections.map(s=><TabsTrigger className="whitespace-normal text-left" key={s.key} value={s.key}>{s.label} ({loading?'…':search.result.pos.filter(p=>matches(p,s.key)).length})</TabsTrigger>)}</TabsList><TabsContent value={active} className="mt-4 space-y-3"><div className="flex flex-wrap justify-between items-center gap-3"><div><h2 className="font-semibold text-heading">{label} · {loading?'…':visible.length}</h2><p className="text-sm text-muted-foreground">{search.summary.length?search.summary.join(' · '):'All companies and projects'}</p></div><ExportMenu result={report} filters={[`Current section: ${label}`,...search.summary]} disabled={loading||!!error||!!statusError} /></div>
    {loading?<p className="text-muted-foreground">Loading…</p>:<div className="table-wrap">{visible.length?<table className="data-table"><thead><tr><th>PO Number</th><th>Vendor</th><th>Project / WBS</th><th>PO Amount</th><th>Current Status</th><th>Pending Action / Description</th><th>Last Updated</th><th>Responsible Person</th><th>Raised By</th><th>On Behalf Of</th></tr></thead><tbody>{visible.map(p=><tr key={p.id} className="cursor-pointer focus-within:bg-muted" onClick={e=>{if(!(e.target as HTMLElement).closest('a,button,input'))void open(p);}}><td><Link to="/po/$id" params={{id:p.id}} className="font-semibold text-primary hover:underline">{p.po_number}</Link></td><td>{p.supplier_name}</td><td>{p.project_code}{p.project_name&&<span className="block text-xs text-muted-foreground">{p.project_name}</span>}</td><td>{p.currency} {fmtMoney(p.total_price)}</td><td><span className="status-chip status-chip-done">{p.workflow_status}</span></td><td className="min-w-56 max-w-80 whitespace-normal break-words">{p.pending_action}</td><td>{fmtDateTime(p.workflow_updated_at||null)}</td><td>{p.responsible_person||'—'}</td><td>{p.raised_by||'—'}</td><td>{p.on_behalf_of||'—'}</td></tr>)}</tbody></table>:<p className="p-8 text-center text-muted-foreground">No matching POs in this section.</p>}</div>}
    </TabsContent></Tabs>
  </div>;
}
