CREATE TABLE public.purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_number TEXT NOT NULL CHECK (length(trim(po_number)) > 0 AND length(po_number) <= 100),
  po_date DATE,
  supplier_name TEXT NOT NULL CHECK (length(trim(supplier_name)) > 0 AND length(supplier_name) <= 200),
  project_code TEXT NOT NULL CHECK (length(trim(project_code)) > 0 AND length(project_code) <= 100),
  requestor TEXT,
  part_number TEXT,
  part_description TEXT,
  hsn_code TEXT,
  quantity NUMERIC CHECK (quantity IS NULL OR quantity >= 0),
  unit_price NUMERIC CHECK (unit_price IS NULL OR unit_price >= 0),
  total_price NUMERIC CHECK (total_price IS NULL OR total_price >= 0),
  notes TEXT,
  pdf_path TEXT,
  original_filename TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  uploaded_by TEXT,
  currency TEXT,
  supplier_details TEXT,
  raised_by TEXT,
  on_behalf_of TEXT,
  review_fields TEXT[] NOT NULL DEFAULT '{}'
);
GRANT SELECT, INSERT ON public.purchase_orders TO anon, authenticated;
GRANT ALL ON public.purchase_orders TO service_role;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read POs" ON public.purchase_orders FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can add POs" ON public.purchase_orders FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE INDEX purchase_orders_created_at_idx ON public.purchase_orders (created_at DESC);
CREATE INDEX purchase_orders_po_number_lower_idx ON public.purchase_orders (lower(po_number));
COMMENT ON COLUMN public.purchase_orders.requestor IS 'DEPRECATED: replaced by distinct raised_by and on_behalf_of; ambiguous legacy values are not copied.';

CREATE TABLE public.po_line_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  line_no INTEGER NOT NULL DEFAULT 1,
  part_number TEXT,
  part_description TEXT,
  hsn_code TEXT,
  quantity NUMERIC CHECK (quantity IS NULL OR quantity >= 0),
  unit_price NUMERIC CHECK (unit_price IS NULL OR unit_price >= 0),
  total_price NUMERIC CHECK (total_price IS NULL OR total_price >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  unit TEXT,
  other_details TEXT
);
GRANT SELECT, INSERT ON public.po_line_items TO anon, authenticated;
GRANT ALL ON public.po_line_items TO service_role;
ALTER TABLE public.po_line_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read line items" ON public.po_line_items FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can add line items" ON public.po_line_items FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE INDEX po_line_items_po_idx ON public.po_line_items (purchase_order_id, line_no);

CREATE POLICY "Anyone can upload PO PDFs" ON storage.objects FOR INSERT TO anon, authenticated WITH CHECK (bucket_id = 'po-documents' AND lower(right(name, 4)) = '.pdf');
CREATE POLICY "Anyone can read PO PDFs" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'po-documents');

CREATE OR REPLACE FUNCTION public.create_po_with_items(po jsonb, items jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path TO 'public' AS $function$
DECLARE new_id UUID; first JSONB := COALESCE(items->0, '{}'::jsonb);
BEGIN
 INSERT INTO public.purchase_orders (po_number, po_date, supplier_name, supplier_details, project_code, raised_by, on_behalf_of, currency, uploaded_by, notes, pdf_path, original_filename, review_fields, part_number, part_description, hsn_code, quantity, unit_price, total_price)
 VALUES (po->>'po_number', NULLIF(po->>'po_date','')::date, po->>'supplier_name', NULLIF(po->>'supplier_details',''), po->>'project_code', NULLIF(po->>'raised_by',''), NULLIF(po->>'on_behalf_of',''), NULLIF(po->>'currency',''), NULLIF(po->>'uploaded_by',''), NULLIF(po->>'notes',''), NULLIF(po->>'pdf_path',''), NULLIF(po->>'original_filename',''), ARRAY(SELECT jsonb_array_elements_text(COALESCE(po->'review_fields','[]'::jsonb))), NULLIF(first->>'part_number',''), NULLIF(first->>'part_description',''), NULLIF(first->>'hsn_code',''), NULLIF(first->>'quantity','')::numeric, NULLIF(first->>'unit_price','')::numeric, COALESCE(NULLIF(po->>'total_price','')::numeric, NULLIF(first->>'total_price','')::numeric)) RETURNING id INTO new_id;
 INSERT INTO public.po_line_items (purchase_order_id, line_no, part_number, part_description, hsn_code, quantity, unit, unit_price, total_price, other_details)
 SELECT new_id, ord::int, NULLIF(e->>'part_number',''), NULLIF(e->>'part_description',''), NULLIF(e->>'hsn_code',''), NULLIF(e->>'quantity','')::numeric, NULLIF(e->>'unit',''), NULLIF(e->>'unit_price','')::numeric, NULLIF(e->>'total_price','')::numeric, NULLIF(e->>'other_details','') FROM jsonb_array_elements(COALESCE(items,'[]'::jsonb)) WITH ORDINALITY AS t(e, ord);
 RETURN new_id;
END $function$;
REVOKE EXECUTE ON FUNCTION public.create_po_with_items(jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_po_with_items(jsonb, jsonb) TO anon, authenticated, service_role;