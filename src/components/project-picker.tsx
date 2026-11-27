import { useState, useId } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { addProject, listProjects, matchingProjects } from '@/lib/catalogue';
export function ProjectPicker({ value, name, onChange, disabled = false }: { value: string; name: string; onChange: (code: string, name: string) => void; disabled?: boolean }) {
  const { data = [], error } = useQuery({ queryKey: ['projects'], queryFn: listProjects });
  const qc = useQueryClient(); const id = useId();
  const [open, setOpen] = useState(false), [query, setQuery] = useState(''), [adding, setAdding] = useState(false);
  const [code, setCode] = useState(''), [newName, setNewName] = useState('');
  const options = matchingProjects(data, query);
  const add = useMutation({ mutationFn: () => addProject(code, newName), onSuccess: async p => { await qc.invalidateQueries({ queryKey: ['projects'] }); onChange(p.code, p.name); setAdding(false); setOpen(false); setCode(''); setNewName(''); toast.success('Project saved'); }, onError: e => toast.error(e.message) });
  return <div className="relative" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
    <div className="relative"><input aria-label="Project / WBS Code" role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" className="field pr-9" disabled={disabled} autoComplete="off" value={open ? query : value ? `${value}${name ? ` – ${name}` : ''}` : ''} placeholder="Select Project / WBS" onFocus={() => { setQuery(''); setOpen(true); }} onChange={e => { setQuery(e.target.value); setOpen(true); }} onKeyDown={e => { if(e.key === 'Escape') setOpen(false); if(e.key === 'ArrowDown') {e.preventDefault(); document.getElementById(`${id}-0`)?.focus();} }} /><ChevronDown className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-muted-foreground" /></div>
    {error && <p className="text-sm text-destructive">Could not load projects: {error.message}</p>}
    {open && <div className="suggestion-list"><ul role="listbox" id={id} aria-label="Projects">{options.map((p,i) => <li key={p.id}><Button id={`${id}-${i}`} variant="ghost" role="option" aria-selected={p.code===value && p.name===name} className="suggestion-item h-auto whitespace-normal justify-start" onClick={() => {onChange(p.code,p.name); setOpen(false);}} onKeyDown={e => {if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault(); document.getElementById(`${id}-${i+(e.key==='ArrowDown'?1:-1)}`)?.focus();} if(e.key==='Escape') setOpen(false);}}><span className="min-w-0"><span className="block break-all font-medium">{p.code}</span><span className="block text-xs text-muted-foreground">{p.name}</span></span></Button></li>)}</ul>{!options.length && <p className="p-3 text-sm text-muted-foreground">No matching projects</p>}<Button variant="ghost" className="w-full justify-start" onClick={() => {setOpen(false);setAdding(true);}}><Plus /> Add New Project/WBS Code</Button></div>}
    <Dialog open={adding} onOpenChange={setAdding}><DialogContent><DialogHeader><DialogTitle>Add Project / WBS</DialogTitle></DialogHeader><form className="space-y-4" onSubmit={e=>{e.preventDefault();add.mutate();}}><label className="block text-sm">Project/WBS Code<input aria-label="New Project/WBS Code" className="field mt-1" required maxLength={100} value={code} onChange={e=>setCode(e.target.value)} /></label><label className="block text-sm">Project Name/Description<input aria-label="Project Name/Description" className="field mt-1" required maxLength={200} value={newName} onChange={e=>setNewName(e.target.value)} /></label><Button disabled={add.isPending} type="submit">{add.isPending?'Saving…':'Save project'}</Button></form></DialogContent></Dialog>
  </div>;
}
