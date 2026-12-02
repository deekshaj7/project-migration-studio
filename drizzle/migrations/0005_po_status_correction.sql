CREATE OR REPLACE FUNCTION public.po_status_stamp()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE corr boolean := current_setting('app.po_correction',true)='on';
BEGIN
 IF NOT corr THEN
 IF TG_OP='INSERT' AND NEW.current_stage IN ('grn_pending','completed') THEN RAISE EXCEPTION 'Receive materials and submit the invoice in order'; END IF;
 IF TG_OP='UPDATE' AND NEW.current_stage='grn_pending' AND OLD.current_stage NOT IN ('invoice_pending','grn_pending') THEN RAISE EXCEPTION 'Receive materials before submitting an invoice'; END IF;
 IF TG_OP='UPDATE' AND OLD.current_stage='custom' AND NEW.current_stage<>'custom' THEN RAISE EXCEPTION 'Use Edit status to move a PO out of a custom status'; END IF;
 IF TG_OP='UPDATE' AND NEW.current_stage=OLD.current_stage AND (NEW.materials_received IS DISTINCT FROM OLD.materials_received OR NEW.invoice_submitted IS DISTINCT FROM OLD.invoice_submitted OR NEW.grn_closed IS DISTINCT FROM OLD.grn_closed) THEN RAISE EXCEPTION 'Use the workflow update to change status'; END IF;
 IF TG_OP='UPDATE' AND ((OLD.current_stage='completed' AND NEW.current_stage NOT IN ('completed','custom')) OR (OLD.current_stage='grn_pending' AND NEW.current_stage IN ('material_pending','invoice_pending')) OR (OLD.current_stage='invoice_pending' AND NEW.current_stage='material_pending')) THEN RAISE EXCEPTION 'Use Edit status to move a PO back'; END IF;
 IF NEW.current_stage='completed' AND TG_OP='UPDATE' AND OLD.current_stage NOT IN ('grn_pending','completed') THEN RAISE EXCEPTION 'Submit the invoice before closing GRN'; END IF;
 IF TG_OP='UPDATE' AND NEW.received_quantity<OLD.received_quantity THEN RAISE EXCEPTION 'Use Edit status to lower the received quantity'; END IF;
 END IF;
 IF NEW.current_stage IN ('invoice_pending','grn_pending','completed') AND NEW.receipt_type<>'full' THEN RAISE EXCEPTION 'Fully receive materials before submitting an invoice'; END IF;
 IF NEW.receipt_type='partial' AND (NEW.current_stage NOT IN ('material_pending','custom') OR NEW.received_quantity IS NULL OR NEW.total_quantity IS NULL OR NEW.received_quantity<=0 OR NEW.received_quantity>=NEW.total_quantity) THEN RAISE EXCEPTION 'Partial receipt requires received quantity greater than zero and below total'; END IF;
 IF NEW.current_stage='grn_pending' AND (NEW.invoice_number IS NULL OR length(trim(NEW.invoice_number))=0) THEN RAISE EXCEPTION 'Enter the invoice number'; END IF;
 IF NEW.current_stage='custom' AND NOT EXISTS(SELECT 1 FROM public.po_custom_statuses WHERE id=NEW.custom_status_id AND active) THEN RAISE EXCEPTION 'Choose an active custom status'; END IF;
 NEW.materials_received:=NEW.receipt_type='full';
 NEW.invoice_submitted:=NEW.current_stage IN ('grn_pending','completed') OR (NEW.current_stage='custom' AND COALESCE(OLD.invoice_submitted,false) AND NOT corr);
 NEW.grn_closed:=NEW.current_stage='completed' OR (NEW.current_stage='custom' AND COALESCE(OLD.grn_closed,false) AND NOT corr);
 IF NEW.materials_received AND NEW.materials_received_at IS NULL THEN NEW.materials_received_at:=now(); END IF;
 IF NEW.invoice_submitted AND NEW.invoice_submitted_at IS NULL THEN NEW.invoice_submitted_at:=now(); END IF;
 IF NEW.grn_closed AND NEW.grn_closed_at IS NULL THEN NEW.grn_closed_at:=now(); END IF;
 IF NOT NEW.materials_received THEN NEW.materials_received_at:=NULL; END IF;
 IF NOT NEW.invoice_submitted THEN NEW.invoice_submitted_at:=NULL; END IF;
 IF NOT NEW.grn_closed THEN NEW.grn_closed_at:=NULL; END IF;
 NEW.updated_at:=now(); NEW.version:=CASE WHEN TG_OP='INSERT' THEN 1 ELSE OLD.version+1 END;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.po_record_activity()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE label text; previous text;
BEGIN
 IF TG_TABLE_NAME='purchase_orders' THEN
 INSERT INTO public.po_status_history(purchase_order_id,current_stage,event_name,actor,actor_user_id) VALUES(NEW.id,'material_pending','PO Uploaded',COALESCE(NEW.uploaded_by,NEW.raised_by),auth.uid()); RETURN NEW;
 END IF;
 IF TG_OP='UPDATE' THEN previous:=OLD.current_stage; END IF;
 label:=CASE WHEN current_setting('app.po_correction',true)='on' THEN 'Status corrected' WHEN NEW.current_stage='custom' THEN (SELECT name FROM public.po_custom_statuses WHERE id=NEW.custom_status_id) WHEN NEW.current_stage='completed' THEN 'GRN closed' WHEN NEW.current_stage='grn_pending' THEN 'Invoice submitted' WHEN NEW.receipt_type='full' THEN 'Materials fully received' WHEN NEW.receipt_type='partial' THEN 'Materials partially received' ELSE 'Workflow updated' END;
 INSERT INTO public.po_status_history(purchase_order_id,previous_stage,current_stage,event_name,remark,actor,actor_user_id,snapshot) VALUES(NEW.purchase_order_id,previous,NEW.current_stage,label,NEW.remark,NEW.updated_by,auth.uid(),to_jsonb(NEW)); RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.correct_po_status(p_po_id uuid, p_expected_version integer, p_stage text, p_custom_status_id uuid, p_invoice_number text, p_updated_by text, p_remark text)
 RETURNS void LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE cur public.po_status; receipt text; inv text;
BEGIN
 IF p_stage NOT IN ('material_pending','invoice_pending','grn_pending','completed','custom') THEN RAISE EXCEPTION 'Choose a status'; END IF;
 IF length(trim(COALESCE(p_updated_by,'')))=0 OR length(p_updated_by)>120 THEN RAISE EXCEPTION 'Enter your name (up to 120 characters)'; END IF;
 IF length(COALESCE(p_remark,''))>2000 THEN RAISE EXCEPTION 'Remark is too long'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_po_id::text,0));
 PERFORM 1 FROM public.purchase_orders WHERE id=p_po_id; IF NOT FOUND THEN RAISE EXCEPTION 'PO not found'; END IF;
 SELECT * INTO cur FROM public.po_status WHERE purchase_order_id=p_po_id FOR UPDATE;
 IF COALESCE(cur.version,0)<>p_expected_version THEN RAISE EXCEPTION 'This PO was updated by someone else. Refresh and try again.'; END IF;
 receipt:=CASE WHEN p_stage='material_pending' THEN 'none' WHEN p_stage='custom' THEN COALESCE(cur.receipt_type,'none') ELSE 'full' END;
 inv:=COALESCE(NULLIF(trim(COALESCE(p_invoice_number,'')),''),cur.invoice_number);
 PERFORM set_config('app.po_correction','on',true);
 IF cur.purchase_order_id IS NULL THEN
  INSERT INTO public.po_status(purchase_order_id,current_stage,receipt_type,invoice_number,custom_status_id,updated_by,remark)
  VALUES(p_po_id,p_stage,receipt,CASE WHEN p_stage IN ('grn_pending','completed') THEN inv END,CASE WHEN p_stage='custom' THEN p_custom_status_id END,trim(p_updated_by),NULLIF(trim(COALESCE(p_remark,'')),''));
 ELSE
  UPDATE public.po_status SET current_stage=p_stage,receipt_type=receipt,
   received_quantity=CASE WHEN receipt='none' THEN NULL WHEN receipt='full' THEN COALESCE(total_quantity,received_quantity) ELSE received_quantity END,
   invoice_number=CASE WHEN p_stage IN ('material_pending','invoice_pending') THEN NULL WHEN p_stage='custom' THEN invoice_number ELSE inv END,
   invoice_date=CASE WHEN p_stage IN ('material_pending','invoice_pending') THEN NULL ELSE invoice_date END,
   custom_status_id=CASE WHEN p_stage='custom' THEN p_custom_status_id END,
   updated_by=trim(p_updated_by),remark=NULLIF(trim(COALESCE(p_remark,'')),'')
  WHERE purchase_order_id=p_po_id;
 END IF;
 PERFORM set_config('app.po_correction','off',true);
END $function$;
GRANT EXECUTE ON FUNCTION public.correct_po_status(uuid,integer,text,uuid,text,text,text) TO anon, authenticated, service_role;