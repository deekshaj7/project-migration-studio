import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AlertTriangle, Loader2, Upload } from "lucide-react";
import { extractPoFromPdf, type ExtractedPO } from "@/lib/extract.functions";
import { manualDetailErrors, uploadPeople } from "@/lib/upload-people";
import { Button } from "@/components/ui/button";
import { ProjectPicker } from "@/components/project-picker";
import { PdfPreview } from "@/components/pdf-preview";
import { findPurchaseOrderByNumber, saveExtractedPurchaseOrder, type DraftLineItem, type DraftPO } from "@/lib/po";

export const Route = createFileRoute("/add")({
  head: () => ({
    meta: [
      { title: "Upload PO — PO Management Portal" },
      { name: "description", content: "Upload a supplier PO PDF; details are extracted automatically for review." },
      { property: "og:title", content: "Upload Purchase Order" },
      { property: "og:description", content: "Upload a supplier PO PDF and review the extracted details." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: UploadPO,
});

const MAX_MB = 15;
const str = (v: string | number | null | undefined) => (v == null ? "" : String(v));

function toBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("Could not read the file"));
    r.readAsDataURL(file);
  });
}

function UploadPO() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const extract = useServerFn(extractPoFromPdf);

  const [file, setFile] = useState<File | null>(null);
  const [projectCode, setProjectCode] = useState("");
  const [projectName, setProjectName] = useState("");
  const [requester, setRequester] = useState("");
  const [onBehalfOf, setOnBehalfOf] = useState("");
  const [step, setStep] = useState<"select" | "extracting" | "review">("select");
  const [stepErr, setStepErr] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  const [po, setPo] = useState<DraftPO | null>(null);
  const [items, setItems] = useState<DraftLineItem[]>([]);
  const [uncertain, setUncertain] = useState<Set<string>>(new Set());
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined> & Partial<Record<keyof DraftPO, string>>>({});
  const [saving, setSaving] = useState(false);
  const [fixable, setFixable] = useState<{ po_number: boolean; supplier_name: boolean }>({ po_number: false, supplier_name: false });
  const [duplicate, setDuplicate] = useState<{ id: string; po_number: string; supplier_name: string } | null>(null);

  useEffect(() => {
    if (!file) { setPdfUrl(null); return; }
    const u = URL.createObjectURL(file);
    setPdfUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  async function onExtract(e: React.FormEvent) {
    e.preventDefault();
    setStepErr(null);
    if (!file) return setStepErr("Please choose a PO PDF.");
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") return setStepErr("Only PDF files are allowed.");
    if (file.size > MAX_MB * 1024 * 1024) return setStepErr(`PDF must be under ${MAX_MB} MB.`);
    setStep("extracting");
    try {
      const base64 = await toBase64(file);
      const res = await extract({ data: { filename: file.name, base64 } });
      if (!res.ok) throw new Error(res.error);
      applyExtraction(res.result);
      setStep("review");
    } catch (err) {
      setStepErr((err as Error).message || "Extraction failed.");
      setStep("select");
    }
  }

  function applyExtraction(x: ExtractedPO) {
    setPo({
      po_number: str(x.po_number), po_date: str(x.po_date), supplier_name: str(x.supplier_name),
      project_code: "", raised_by: "", on_behalf_of: "", uploaded_by: "",
      total_price: str(x.grand_total), notes: "", currency: str(x.currency), supplier_details: str(x.supplier_details),
    });
    setItems(x.line_items.length ? x.line_items.map((i) => ({
      part_number: str(i.part_number), part_description: str(i.part_description), hsn_code: str(i.hsn_code), unit: str(i.unit), other_details: str(i.other_details),
      quantity: str(i.quantity), unit_price: str(i.unit_price), total_price: str(i.total_price),
    })) : []);
    setUncertain(new Set(x.uncertain_fields));
    setFixable({ po_number: !x.po_number?.trim(), supplier_name: !x.supplier_name?.trim() });
    setAiNote(!x.document_readable ? `This may not be a readable purchase order. ${x.notes ?? ""}` : x.notes);
  }

  async function onSave() {
    if (!po || !file || saving) return;
    const people = uploadPeople({ projectCode, requester, onBehalfOf });
    const errs: Record<string, string> & Partial<Record<keyof DraftPO, string>> = { ...manualDetailErrors({ projectCode, requester }) };
    if (!po.po_number.trim()) errs.po_number = "PO Number is required";
    if (!po.supplier_name.trim()) errs.supplier_name = "Supplier name is required";
    if (po.po_date && !/^\d{4}-\d{2}-\d{2}$/.test(po.po_date)) errs.po_date = "Use a valid date";
    const badNum = (v: string) => v.trim() !== "" && (isNaN(Number(v)) || Number(v) < 0);
    if (badNum(po.total_price)) errs.total_price = "Enter a valid number";
    items.forEach((it, i) => (["quantity", "unit_price", "total_price"] as const).forEach((k) => {
      if (badNum(it[k])) errs[`line_items.${i}.${k}`] = "Invalid number";
    }));
    setErrors(errs);
    if (Object.keys(errs).length) { toast.error("Please fill the required details marked in red before saving"); return; }
    setSaving(true);
    try {
      const existing = await findPurchaseOrderByNumber(po.po_number);
      if (existing) {
        setDuplicate(existing);
        toast.error(`PO ${existing.po_number} already exists — not saved`);
        setSaving(false);
        return;
      }
      setDuplicate(null);
      const cleanItems = items.filter((i) => Object.values(i).some((v) => v.trim()));
      await saveExtractedPurchaseOrder(
        { ...po, ...people, project_name: projectName, po_number: po.po_number.trim(), supplier_name: po.supplier_name.trim(), review_fields: [...uncertain] },
        cleanItems, file,
      );
      await qc.invalidateQueries({ queryKey: ["pos"] });
      toast.success(`Purchase order ${po.po_number} saved`);
      navigate({ to: "/" });
    } catch (err) {
      toast.error((err as Error).message);
      setSaving(false);
    }
  }

  if (step !== "review" || !po) {
    return (
      <form onSubmit={onExtract} className="mx-auto max-w-xl space-y-6" noValidate>
        <h1 className="page-title">Upload PO</h1>
        <section className="card-panel space-y-5">
          <div>
            <label className="mb-1 block text-sm font-medium text-heading">Upload PO</label>
            <label className="dropzone">
              <Upload className="h-5 w-5 text-primary" />
              <span>{file ? file.name : "Click to choose a PDF file"}</span>
              <input type="file" accept="application/pdf,.pdf" className="sr-only" disabled={step === "extracting"}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-heading" htmlFor="project-code">Project / WBS Code *</label>
            <ProjectPicker value={projectCode} name={projectName} disabled={step === "extracting"} onChange={(code, name) => { setProjectCode(code); setProjectName(name); }} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-heading" htmlFor="requester">PO requester (raised by) *</label>
            <input id="requester" className="field" value={requester} maxLength={120} disabled={step === "extracting"}
              onChange={(e) => setRequester(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-heading" htmlFor="on-behalf-of">Requesting on behalf of</label>
            <input id="on-behalf-of" className="field" value={onBehalfOf} maxLength={120} disabled={step === "extracting"}
              onChange={(e) => setOnBehalfOf(e.target.value)} />
          </div>
          {stepErr && <p className="text-sm text-destructive">{stepErr}</p>}
          {step === "extracting" && (
            <div className="flex items-center gap-2 rounded-md bg-muted p-3 text-sm text-heading">
              <Loader2 className="h-4 w-4 animate-spin text-primary" /> Reading the PDF and extracting PO details… this can take up to a minute.
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Link to="/" className="btn btn-outline">Cancel</Link>
            <Button type="submit" className="btn btn-primary" disabled={step === "extracting"}>
              {step === "extracting" ? "Extracting…" : "Extract Details"}
            </Button>
          </div>
        </section>
      </form>
    );
  }

  const flag = (key: string, value: string) => (uncertain.has(key) ? "uncertain" : !value.trim() ? "missing" : null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Review Extracted Details</h1>
        <Button className="btn btn-outline" onClick={() => { setStep("select"); setPo(null); }} disabled={saving}>Start Over</Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Details read from <span className="font-medium text-heading">{file?.name}</span>. Fields marked
        <span className="badge-missing mx-1">Missing</span> were not found and
        <span className="badge-uncertain mx-1">Check</span> were hard to read.
      </p>
      {duplicate && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4" />
          PO {duplicate.po_number} ({duplicate.supplier_name}) is already saved, so this upload was not saved again.
          <Link to="/po/$id" params={{ id: duplicate.id }} className="font-medium underline">Open existing PO</Link>
        </div>
      )}
      {aiNote && <div className="flex items-start gap-2 rounded-md border border-border bg-muted p-3 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 text-destructive" />{aiNote}</div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-6">
          <section className="manual-panel">
            <h2 className="text-lg font-semibold text-heading">Your details</h2>
            <p className="mb-4 text-sm text-muted-foreground">Typed by you — not read from the PDF.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <F label="Project / WBS Code *" error={errors.project_code}>
                <ProjectPicker value={projectCode} name={projectName} onChange={(code, name) => { setProjectCode(code); setProjectName(name); }} />
              </F>
              <F label="PO requester (raised by) *" error={errors.raised_by}>
                <input id="review-requester" aria-label="PO requester (raised by)" className="field" maxLength={120} value={requester} onChange={(e) => setRequester(e.target.value)} />
              </F>
              <div className="sm:col-span-2">
                <F label="Requesting on behalf of">
                  <input id="review-on-behalf-of" aria-label="Requesting on behalf of" className="field" maxLength={120} value={onBehalfOf} onChange={(e) => setOnBehalfOf(e.target.value)} />
                </F>
              </div>
            </div>
          </section>

          <section className="card-panel">
            <h2 className="mb-4 text-lg font-semibold text-heading">Purchase Order</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <F label="PO Number *" flag={flag("po_number", po.po_number)} error={errors.po_number}><input aria-label="PO Number" className="field" value={po.po_number} readOnly={!fixable.po_number} maxLength={100} onChange={(e) => setPo({ ...po, po_number: e.target.value })} /></F>
              <F label="PO Date" flag={flag("po_date", po.po_date)} error={errors.po_date}><input type="date" className="field" value={po.po_date} readOnly /></F>
              <F label="Supplier / Vendor *" flag={flag("supplier_name", po.supplier_name)} error={errors.supplier_name}><input aria-label="Supplier / Vendor" className="field" value={po.supplier_name} readOnly={!fixable.supplier_name} maxLength={200} onChange={(e) => setPo({ ...po, supplier_name: e.target.value })} /></F>
              <F label="PO Total" flag={flag("grand_total", po.total_price)} error={errors.total_price}><input inputMode="decimal" className="field" value={po.total_price} readOnly /></F>
              <F label="Currency" flag={flag("currency", po.currency)}><input className="field" value={po.currency} readOnly /></F>
              <div className="sm:col-span-2">
                <F label="Supplier Details" flag={flag("supplier_details", po.supplier_details)}><textarea className="field min-h-16" value={po.supplier_details} readOnly /></F>
              </div>
              <F label="Notes"><input aria-label="Notes" className="field" maxLength={1000} value={po.notes} onChange={(e) => setPo({ ...po, notes: e.target.value })} /></F>
            </div>
          </section>

          <section className="card-panel">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-heading">Line Items ({items.length})</h2>
            </div>
            <div className="space-y-4">
              {items.map((it, i) => {
                const k = (f: string) => `line_items.${i}.${f}`;
                return (
                  <div key={i} className="rounded-lg border border-border p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-sm font-semibold text-heading">Item {i + 1}</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <F label="Part Number" flag={flag(k("part_number"), it.part_number)}><input className="field" value={it.part_number} readOnly /></F>
                      <F label="HSN Code" flag={flag(k("hsn_code"), it.hsn_code)}><input className="field" value={it.hsn_code} readOnly /></F>
                      <F label="Quantity" flag={flag(k("quantity"), it.quantity)} error={errors[k("quantity")]}><input inputMode="decimal" className="field" value={it.quantity} readOnly /></F>
                      <div className="sm:col-span-3">
                        <F label="Description" flag={flag(k("part_description"), it.part_description)}><textarea className="field min-h-16" value={it.part_description} readOnly /></F>
                      </div>
                      <F label="Unit Price" flag={flag(k("unit_price"), it.unit_price)} error={errors[k("unit_price")]}><input inputMode="decimal" className="field" value={it.unit_price} readOnly /></F>
                      <F label="Total Price" flag={flag(k("total_price"), it.total_price)} error={errors[k("total_price")]}><input inputMode="decimal" className="field" value={it.total_price} readOnly /></F>
                      <F label="Unit"><input className="field" value={it.unit} readOnly /></F>
                      <div className="sm:col-span-3">
                        <F label="Other Details"><input className="field" value={it.other_details} readOnly /></F>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="flex justify-end gap-2">
            <Link to="/" className="btn btn-outline">Cancel</Link>
            <Button className="btn btn-primary" onClick={onSave} disabled={saving}>{saving ? "Saving…" : "Confirm and Save"}</Button>
          </div>
        </div>

        <section className="card-panel min-w-0 lg:sticky lg:top-4 lg:self-start">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-heading">Uploaded PDF</h2>
            {pdfUrl && <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">Open in new tab</a>}
          </div>
          {file && <PdfPreview blob={file} />}
        </section>
      </div>
    </div>
  );
}

function F({ label, flag, error, children }: { label: string; flag?: "missing" | "uncertain" | null | undefined; error?: string | undefined; children: ReactNode }) {
  return (
    <div>
      <label className="mb-1 flex items-center gap-2 text-sm font-medium text-heading">
        {label}
        {flag === "missing" && <span className="badge-missing">Missing</span>}
        {flag === "uncertain" && <span className="badge-uncertain">Check</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-sm text-destructive">{error}</p>}
    </div>
  );
}
