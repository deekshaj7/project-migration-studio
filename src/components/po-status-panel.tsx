import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, MessageSquare } from "lucide-react";
import { fmtDate, fmtDateTime, type PurchaseOrder } from "@/lib/po";
import { addComment, CHECKS, listComments, listStatuses, setCheck, type CheckKey } from "@/lib/status";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

/** Checklist and saved description history for one PO. */
export function PoStatusPanel({ po, showPoLink = true }: { po: PurchaseOrder; showPoLink?: boolean }) {
  const qc = useQueryClient();
  const { data: statuses } = useQuery({ queryKey: ["po-status"], queryFn: listStatuses });
  const { data: comments = [], isLoading: loadingComments } = useQuery({ queryKey: ["po-comments", po.id], queryFn: () => listComments(po.id) });
  const status = statuses?.get(po.id);
  const [name, setName] = useState("");
  const [text, setText] = useState("");

  const toggle = useMutation({
    mutationFn: ({ key, value }: { key: CheckKey; value: boolean }) => setCheck(po.id, key, value, status, name),
    onSuccess: async (_d, v) => {
      await qc.invalidateQueries({ queryKey: ["po-status"] });
      toast.success(`${CHECKS.find((c) => c.key === v.key)?.label} ${v.value ? "marked" : "unmarked"} for PO ${po.po_number}`);
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const comment = useMutation({
    mutationFn: () => addComment(po.id, text, name),
    onSuccess: async () => {
      setText("");
      await qc.invalidateQueries({ queryKey: ["po-comments", po.id] });
      toast.success("Description saved");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <section className="card-panel space-y-5" aria-label={`Status of PO ${po.po_number}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-heading">PO {po.po_number}</h2>
          <p className="text-sm text-muted-foreground">{po.supplier_name} · {fmtDate(po.po_date)} · Project {po.project_code}</p>
          <p className="mt-1 text-sm text-heading">Raised by <span className="font-semibold">{po.raised_by || "—"}</span> · On behalf of <span className="font-semibold">{po.on_behalf_of || "—"}</span></p>
        </div>
        {showPoLink && <Link to="/po/$id" params={{ id: po.id }} className="btn btn-outline btn-sm">View full PO</Link>}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold text-heading">Checklist</h3>
        <div className="grid gap-2 sm:grid-cols-3">
          {CHECKS.map((c) => {
            const checked = !!status?.[c.key];
            const at = status?.[`${c.key}_at` as const];
            return (
              <label key={c.key} className="check-row">
                <Checkbox checked={checked} disabled={toggle.isPending || !statuses}
                  onCheckedChange={(v) => toggle.mutate({ key: c.key, value: v === true })} aria-label={c.label} />
                <span className="flex flex-col">
                  {c.label}
                  <span className="text-xs font-normal text-muted-foreground">{checked && at ? fmtDateTime(at) : "Not done"}</span>
                </span>
              </label>
            );
          })}
        </div>
        {status?.updated_by && <p className="mt-2 text-xs text-muted-foreground">Last updated by {status.updated_by} · {fmtDateTime(status.updated_at)}</p>}
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-heading">Description</h3>
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); comment.mutate(); }}>
          <input className="field" placeholder="Your name (optional)" aria-label="Your name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          <textarea className="field min-h-24" placeholder="Type your update, e.g. invoice no., GRN details, delays…" aria-label="Description" maxLength={2000}
            value={text} onChange={(e) => setText(e.target.value)} />
          <div className="flex justify-end">
            <Button type="submit" className="btn btn-primary" disabled={comment.isPending || !text.trim()}>
              {comment.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Save description
            </Button>
          </div>
        </form>

        <div>
          <h4 className="mb-2 text-sm font-medium text-muted-foreground">Previous comments ({comments.length})</h4>
          {loadingComments ? <p className="text-sm text-muted-foreground">Loading…</p> : comments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No comments yet.</p>
          ) : (
            <ul className="space-y-2">
              {comments.map((c) => (
                <li key={c.id} className="rounded-md border border-border bg-muted/40 p-3">
                  <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <MessageSquare className="h-3.5 w-3.5" /> {c.author || "Anonymous"} · {fmtDateTime(c.created_at)}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-heading">{c.body}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
