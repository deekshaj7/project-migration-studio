import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
export type Project = Tables<'po_projects'>;
export async function listProjects() {
  const rows: Project[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from('po_projects').select('*').order('code').order('id').range(offset, offset + 499);
    if (error) throw new Error(error.message);
    rows.push(...data || []); if (!data || data.length < 500) return rows;
  }
}
export async function addProject(code: string, name: string) {
  if (!code.trim() || !name.trim()) throw new Error('Enter both project code and project name.');
  const { data, error } = await supabase.from('po_projects').insert({ code: code.trim(), name: name.trim() }).select().single();
  if (error) throw new Error(error.code === '23505' ? 'This project code and name already exist.' : error.message);
  return data;
}
export function matchingProjects(projects: Project[], query: string) {
  const q = query.trim().toLowerCase();
  return projects.filter(p => p.active && `${p.code} ${p.name}`.toLowerCase().includes(q));
}
