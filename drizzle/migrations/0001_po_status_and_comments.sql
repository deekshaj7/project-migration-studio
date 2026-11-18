CREATE TABLE public.po_status (
  purchase_order_id UUID PRIMARY KEY REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  materials_received BOOLEAN NOT NULL DEFAULT false,
  materials_received_at TIMESTAMPTZ,
  invoice_submitted BOOLEAN NOT NULL DEFAULT false,
  invoice_submitted_at TIMESTAMPTZ,
  grn_closed BOOLEAN NOT NULL DEFAULT false,
  grn_closed_at TIMESTAMPTZ,
  updated_by TEXT CHECK (updated_by IS NULL OR length(updated_by) <= 120),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.po_status TO anon, authenticated;
GRANT ALL ON public.po_status TO service_role;
ALTER TABLE public.po_status ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read PO status" ON public.po_status FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can add PO status" ON public.po_status FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Anyone can update PO status" ON public.po_status FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.po_status_stamp() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.materials_received AND (TG_OP = 'INSERT' OR NOT OLD.materials_received) THEN NEW.materials_received_at := now();
  ELSIF NOT NEW.materials_received THEN NEW.materials_received_at := NULL;
  ELSE NEW.materials_received_at := OLD.materials_received_at; END IF;
  IF NEW.invoice_submitted AND (TG_OP = 'INSERT' OR NOT OLD.invoice_submitted) THEN NEW.invoice_submitted_at := now();
  ELSIF NOT NEW.invoice_submitted THEN NEW.invoice_submitted_at := NULL;
  ELSE NEW.invoice_submitted_at := OLD.invoice_submitted_at; END IF;
  IF NEW.grn_closed AND (TG_OP = 'INSERT' OR NOT OLD.grn_closed) THEN NEW.grn_closed_at := now();
  ELSIF NOT NEW.grn_closed THEN NEW.grn_closed_at := NULL;
  ELSE NEW.grn_closed_at := OLD.grn_closed_at; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER po_status_stamp BEFORE INSERT OR UPDATE ON public.po_status FOR EACH ROW EXECUTE FUNCTION public.po_status_stamp();

CREATE TABLE public.po_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (length(trim(body)) > 0 AND length(body) <= 2000),
  author TEXT CHECK (author IS NULL OR length(author) <= 120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.po_comments TO anon, authenticated;
GRANT ALL ON public.po_comments TO service_role;
ALTER TABLE public.po_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read PO comments" ON public.po_comments FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can add PO comments" ON public.po_comments FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE INDEX po_comments_po_idx ON public.po_comments (purchase_order_id, created_at DESC);