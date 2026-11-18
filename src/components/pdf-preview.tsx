import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PDFDocumentProxy, PDFDocumentLoadingTask } from "pdfjs-dist";

export function PdfPreview({ blob }: { blob: Blob }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    let loading: PDFDocumentLoadingTask | undefined;
    setDoc(null); setPage(1); setError("");
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (cancelled) return;
      loading = pdfjs.getDocument({ data: bytes });
      const document = await loading.promise;
      if (!cancelled) setDoc(document);
      else await loading.destroy();
    })().catch(() => { if (!cancelled) setError("This PDF cannot be previewed. Download the original document instead."); });
    return () => { cancelled = true; void loading?.destroy(); };
  }, [blob]);
  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    let task: { cancel: () => void } | undefined;
    (async () => {
      const pdfPage = await doc.getPage(page);
      const target = canvas.current;
      if (!target || cancelled) return;
      const viewport = pdfPage.getViewport({ scale: 1.5 });
      target.width = viewport.width; target.height = viewport.height;
      const rendering = pdfPage.render({ canvas: target, viewport });
      task = rendering;
      await rendering.promise;
    })().catch((e: Error) => { if (!cancelled && e.name !== "RenderingCancelledException") setError("Preview unavailable. Download the original PDF instead."); });
    return () => { cancelled = true; task?.cancel(); };
  }, [doc, page]);
  return <div className="space-y-3">
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : !doc ?
      <div className="flex items-center gap-2 p-6"><Loader2 className="h-4 w-4 animate-spin" /> Loading PDF…</div> :
      <div className="flex items-center justify-center gap-3">
        <Button variant="outline" size="icon" aria-label="Previous PDF page" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft /></Button>
        <span className="text-sm">Page {page} of {doc.numPages}</span>
        <Button variant="outline" size="icon" aria-label="Next PDF page" disabled={page === doc.numPages} onClick={() => setPage(page + 1)}><ChevronRight /></Button>
      </div>}
    <div className="max-h-[70vh] overflow-auto bg-muted"><canvas ref={canvas} aria-label={`PDF page ${page}`} className="mx-auto h-auto max-w-full" /></div>
  </div>;
}