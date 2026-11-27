CREATE TABLE public.po_projects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL CHECK(length(trim(code)) BETWEEN 1 AND 100), name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 200), active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT ON public.po_projects TO anon, authenticated; GRANT ALL ON public.po_projects TO service_role;
ALTER TABLE public.po_projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read projects" ON public.po_projects FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Add projects" ON public.po_projects FOR INSERT TO anon, authenticated WITH CHECK (active=true);
CREATE UNIQUE INDEX po_projects_unique ON public.po_projects (lower(trim(code)),lower(trim(name)));
CREATE TABLE public.po_custom_statuses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100), description text NOT NULL DEFAULT '' CHECK(length(description)<=1000), active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT ON public.po_custom_statuses TO anon, authenticated; GRANT ALL ON public.po_custom_statuses TO service_role;
ALTER TABLE public.po_custom_statuses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read custom statuses" ON public.po_custom_statuses FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Add custom statuses" ON public.po_custom_statuses FOR INSERT TO anon, authenticated WITH CHECK (active=true);
CREATE UNIQUE INDEX po_custom_statuses_unique ON public.po_custom_statuses (lower(trim(name)));
ALTER TABLE public.purchase_orders ADD COLUMN project_name text;
ALTER TABLE public.po_status ADD COLUMN current_stage text NOT NULL DEFAULT 'material_pending', ADD COLUMN receipt_type text NOT NULL DEFAULT 'none', ADD COLUMN received_quantity numeric, ADD COLUMN total_quantity numeric, ADD COLUMN receipt_unit text, ADD COLUMN receipt_date date, ADD COLUMN remark text, ADD COLUMN invoice_number text, ADD COLUMN invoice_date date, ADD COLUMN invoice_pdf_path text, ADD COLUMN invoice_filename text, ADD COLUMN custom_status_id uuid REFERENCES public.po_custom_statuses(id), ADD COLUMN version integer NOT NULL DEFAULT 0;
CREATE INDEX po_status_custom_idx ON public.po_status(custom_status_id);
UPDATE public.po_status SET current_stage=CASE WHEN grn_closed THEN 'completed' WHEN invoice_submitted THEN 'grn_pending' WHEN materials_received THEN 'invoice_pending' ELSE 'material_pending' END, receipt_type=CASE WHEN materials_received OR invoice_submitted OR grn_closed THEN 'full' ELSE 'none' END;
ALTER TABLE public.po_status ADD CONSTRAINT po_stage_valid CHECK(current_stage IN ('material_pending','invoice_pending','grn_pending','completed','custom')), ADD CONSTRAINT po_receipt_valid CHECK(receipt_type IN ('none','partial','full')), ADD CONSTRAINT po_quantities_valid CHECK((received_quantity IS NULL OR received_quantity>=0) AND (total_quantity IS NULL OR total_quantity>0) AND (received_quantity IS NULL OR total_quantity IS NULL OR received_quantity<=total_quantity)), ADD CONSTRAINT po_remark_limit CHECK(length(remark)<=2000), ADD CONSTRAINT po_invoice_limit CHECK(length(invoice_number)<=120);
CREATE TABLE public.po_status_history (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), purchase_order_id uuid NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE, previous_stage text, current_stage text NOT NULL, event_name text NOT NULL, remark text, actor text, actor_user_id uuid, snapshot jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.po_status_history TO anon, authenticated; GRANT ALL ON public.po_status_history TO service_role;
ALTER TABLE public.po_status_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read workflow history" ON public.po_status_history FOR SELECT TO anon, authenticated USING(true);
CREATE INDEX po_history_po_date_idx ON public.po_status_history(purchase_order_id,created_at);
INSERT INTO public.po_status_history(purchase_order_id,current_stage,event_name,actor,created_at) SELECT id,'material_pending','PO Uploaded',COALESCE(uploaded_by,raised_by),created_at FROM public.purchase_orders;
INSERT INTO public.po_status_history(purchase_order_id,previous_stage,current_stage,event_name,actor,created_at) SELECT purchase_order_id,'material_pending','invoice_pending','Materials fully received (legacy)',updated_by,COALESCE(materials_received_at,updated_at) FROM public.po_status WHERE materials_received;
INSERT INTO public.po_status_history(purchase_order_id,previous_stage,current_stage,event_name,actor,created_at) SELECT purchase_order_id,'invoice_pending','grn_pending','Invoice submitted (legacy)',updated_by,COALESCE(invoice_submitted_at,updated_at) FROM public.po_status WHERE invoice_submitted;
INSERT INTO public.po_status_history(purchase_order_id,previous_stage,current_stage,event_name,actor,created_at) SELECT purchase_order_id,'grn_pending','completed','GRN closed (legacy)',updated_by,COALESCE(grn_closed_at,updated_at) FROM public.po_status WHERE grn_closed;
CREATE OR REPLACE FUNCTION public.po_status_stamp() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.current_stage=OLD.current_stage AND (NEW.materials_received IS DISTINCT FROM OLD.materials_received OR NEW.invoice_submitted IS DISTINCT FROM OLD.invoice_submitted OR NEW.grn_closed IS DISTINCT FROM OLD.grn_closed) THEN RAISE EXCEPTION 'Use the workflow update to change status'; END IF;
 IF TG_OP='UPDATE' AND ((OLD.current_stage='completed' AND NEW.current_stage NOT IN ('completed','custom')) OR (OLD.current_stage='grn_pending' AND NEW.current_stage IN ('material_pending','invoice_pending')) OR (OLD.current_stage='invoice_pending' AND NEW.current_stage='material_pending')) THEN RAISE EXCEPTION 'Backward corrections require administrator access'; END IF;
 IF NEW.current_stage IN ('invoice_pending','grn_pending','completed') AND NEW.receipt_type<>'full' THEN RAISE EXCEPTION 'Fully receive materials before submitting an invoice'; END IF;
 IF NEW.receipt_type='partial' AND (NEW.current_stage NOT IN ('material_pending','custom') OR NEW.received_quantity IS NULL OR NEW.total_quantity IS NULL OR NEW.received_quantity<=0 OR NEW.received_quantity>=NEW.total_quantity) THEN RAISE EXCEPTION 'Partial receipt requires received quantity greater than zero and below total'; END IF;
 IF NEW.current_stage='grn_pending' AND (NEW.invoice_number IS NULL OR length(trim(NEW.invoice_number))=0) THEN RAISE EXCEPTION 'Enter the invoice number'; END IF;
 IF NEW.current_stage='completed' AND TG_OP='UPDATE' AND OLD.current_stage NOT IN ('grn_pending','completed') THEN RAISE EXCEPTION 'Submit the invoice before closing GRN'; END IF;
 IF NEW.current_stage='custom' AND NOT EXISTS(SELECT 1 FROM public.po_custom_statuses WHERE id=NEW.custom_status_id AND active) THEN RAISE EXCEPTION 'Choose an active custom status'; END IF;
 IF TG_OP='UPDATE' AND NEW.received_quantity<OLD.received_quantity THEN RAISE EXCEPTION 'Received quantity cannot decrease without administrator correction'; END IF;
 NEW.materials_received:=NEW.receipt_type='full'; NEW.invoice_submitted:=NEW.current_stage IN ('grn_pending','completed') OR (NEW.current_stage='custom' AND COALESCE(OLD.invoice_submitted,false)); NEW.grn_closed:=NEW.current_stage='completed' OR (NEW.current_stage='custom' AND COALESCE(OLD.grn_closed,false));
 IF NEW.materials_received AND NEW.materials_received_at IS NULL THEN NEW.materials_received_at:=now(); END IF;
 IF NEW.invoice_submitted AND NEW.invoice_submitted_at IS NULL THEN NEW.invoice_submitted_at:=now(); END IF;
 IF NEW.grn_closed AND NEW.grn_closed_at IS NULL THEN NEW.grn_closed_at:=now(); END IF;
 NEW.updated_at:=now(); NEW.version:=CASE WHEN TG_OP='INSERT' THEN 1 ELSE OLD.version+1 END;
 RETURN NEW;
END $$;
CREATE FUNCTION public.po_record_activity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE label text; previous text;
BEGIN
 IF TG_TABLE_NAME='purchase_orders' THEN
 INSERT INTO public.po_status_history(purchase_order_id,current_stage,event_name,actor,actor_user_id) VALUES(NEW.id,'material_pending','PO Uploaded',COALESCE(NEW.uploaded_by,NEW.raised_by),auth.uid()); RETURN NEW;
 END IF;
 IF TG_OP='UPDATE' THEN previous:=OLD.current_stage; END IF;
 label:=CASE WHEN NEW.current_stage='custom' THEN (SELECT name FROM public.po_custom_statuses WHERE id=NEW.custom_status_id) WHEN NEW.current_stage='completed' THEN 'GRN closed' WHEN NEW.current_stage='grn_pending' THEN 'Invoice submitted' WHEN NEW.receipt_type='full' THEN 'Materials fully received' WHEN NEW.receipt_type='partial' THEN 'Materials partially received' ELSE 'Workflow updated' END;
 INSERT INTO public.po_status_history(purchase_order_id,previous_stage,current_stage,event_name,remark,actor,actor_user_id,snapshot) VALUES(NEW.purchase_order_id,previous,NEW.current_stage,label,NEW.remark,NEW.updated_by,auth.uid(),to_jsonb(NEW)); RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.po_record_activity() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER po_upload_activity AFTER INSERT ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.po_record_activity();
CREATE TRIGGER po_workflow_activity AFTER INSERT OR UPDATE ON public.po_status FOR EACH ROW EXECUTE FUNCTION public.po_record_activity();
CREATE FUNCTION public.update_po_workflow(p_po_id uuid, p_expected_version integer, p_update jsonb) RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
DECLARE cur public.po_status; row_data public.po_status; stage text;
BEGIN
 PERFORM 1 FROM public.purchase_orders WHERE id=p_po_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PO not found'; END IF;
 SELECT * INTO cur FROM public.po_status WHERE purchase_order_id=p_po_id FOR UPDATE;
 IF COALESCE(cur.version,0)<>p_expected_version THEN RAISE EXCEPTION 'This PO was updated by someone else. Refresh and try again.'; END IF;
 stage:=p_update->>'current_stage';
 IF length(trim(COALESCE(p_update->>'updated_by','')))=0 OR length(p_update->>'updated_by')>120 THEN RAISE EXCEPTION 'Enter your name (up to 120 characters)'; END IF;
 IF cur.current_stage='custom' AND stage<>'custom' THEN RAISE EXCEPTION 'Returning from a custom status requires administrator correction'; END IF;
 row_data:=jsonb_populate_record(cur,p_update);
 INSERT INTO public.po_status(purchase_order_id,current_stage,receipt_type,received_quantity,total_quantity,receipt_unit,receipt_date,remark,invoice_number,invoice_date,invoice_pdf_path,invoice_filename,custom_status_id,updated_by)
 VALUES(p_po_id,stage,COALESCE(row_data.receipt_type,'none'),row_data.received_quantity,row_data.total_quantity,row_data.receipt_unit,row_data.receipt_date,row_data.remark,row_data.invoice_number,row_data.invoice_date,row_data.invoice_pdf_path,row_data.invoice_filename,row_data.custom_status_id,row_data.updated_by)
 ON CONFLICT(purchase_order_id) DO UPDATE SET current_stage=EXCLUDED.current_stage,receipt_type=EXCLUDED.receipt_type,received_quantity=EXCLUDED.received_quantity,total_quantity=EXCLUDED.total_quantity,receipt_unit=EXCLUDED.receipt_unit,receipt_date=EXCLUDED.receipt_date,remark=EXCLUDED.remark,invoice_number=EXCLUDED.invoice_number,invoice_date=EXCLUDED.invoice_date,invoice_pdf_path=EXCLUDED.invoice_pdf_path,invoice_filename=EXCLUDED.invoice_filename,custom_status_id=EXCLUDED.custom_status_id,updated_by=EXCLUDED.updated_by;
END $$;
GRANT EXECUTE ON FUNCTION public.update_po_workflow(uuid,integer,jsonb) TO anon,authenticated,service_role;
CREATE FUNCTION public.po_project_name_stamp() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.project_name:=NULLIF(current_setting('app.po_project_name',true),''); RETURN NEW; END $$;
COMMENT ON FUNCTION public.po_project_name_stamp() IS 'Reserved for explicit catalogue descriptions; existing codes are preserved.';