import { useState } from "react";
import { Download, Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PdfPreview } from "@/components/pdf-preview";
import { fileStorage, downloadPdf, type PurchaseOrder } from "@/lib/po";

export function PoDocumentActions({ po }: { po: PurchaseOrder }) {
  const [open, setOpen] = useState(false);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const path = po.pdf_path;
  if (!path) return <span className="text-xs text-muted-foreground">No PDF</span>;
  const name = po.original_filename || `${po.po_number}.pdf`;
  async function view() {
    setOpen(true); setBlob(null); setError("");
    try { setBlob(await fileStorage.blob(path as string)); }
    catch (e) { setError((e as Error).message); }
  }
  async function download() {
    if (!path) return;
    setDownloading(true);
    try { await downloadPdf(path, name); }
    catch (e) { toast.error((e as Error).message); }
    finally { setDownloading(false); }
  }
  return <>
    <span className="inline-flex flex-wrap gap-2">
      <Button variant="outline" size="sm" onClick={view}><Eye /> View PDF</Button>
      <Button variant="outline" size="sm" disabled={downloading} onClick={download}><Download /> {downloading ? "Downloading…" : "Download PDF"}</Button>
    </span>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[95vh] max-w-4xl overflow-auto">
        <DialogHeader><DialogTitle className="break-all pr-6">{name}</DialogTitle></DialogHeader>
        <div><Button variant="outline" size="sm" disabled={downloading} onClick={download}><Download /> Download PDF</Button></div>
        {error ? <div className="space-y-3"><p role="alert" className="text-destructive">{error}</p><Button variant="outline" onClick={view}>Retry</Button></div> : blob ? <PdfPreview blob={blob} /> : <p className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Retrieving PDF…</p>}
      </DialogContent>
    </Dialog>
  </>;
}