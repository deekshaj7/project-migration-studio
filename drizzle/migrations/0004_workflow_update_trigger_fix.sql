CREATE OR REPLACE FUNCTION public.update_po_workflow(p_po_id uuid,p_expected_version integer,p_update jsonb) RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
DECLARE cur public.po_status; row_data public.po_status; stage text;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_po_id::text,0));
 PERFORM 1 FROM public.purchase_orders WHERE id=p_po_id; IF NOT FOUND THEN RAISE EXCEPTION 'PO not found'; END IF;
 SELECT * INTO cur FROM public.po_status WHERE purchase_order_id=p_po_id FOR UPDATE;
 IF COALESCE(cur.version,0)<>p_expected_version THEN RAISE EXCEPTION 'This PO was updated by someone else. Refresh and try again.'; END IF;
 stage:=p_update->>'current_stage';
 IF length(trim(COALESCE(p_update->>'updated_by','')))=0 OR length(p_update->>'updated_by')>120 THEN RAISE EXCEPTION 'Enter your name (up to 120 characters)'; END IF;
 IF cur.current_stage='custom' AND stage<>'custom' THEN RAISE EXCEPTION 'Returning from a custom status requires administrator correction'; END IF;
 row_data:=jsonb_populate_record(cur,p_update);
 IF cur.purchase_order_id IS NULL THEN
 INSERT INTO public.po_status(purchase_order_id,current_stage,receipt_type,received_quantity,total_quantity,receipt_unit,receipt_date,remark,invoice_number,invoice_date,invoice_pdf_path,invoice_filename,custom_status_id,updated_by)
 VALUES(p_po_id,stage,COALESCE(row_data.receipt_type,'none'),row_data.received_quantity,row_data.total_quantity,row_data.receipt_unit,row_data.receipt_date,row_data.remark,row_data.invoice_number,row_data.invoice_date,row_data.invoice_pdf_path,row_data.invoice_filename,row_data.custom_status_id,row_data.updated_by);
 ELSE
 UPDATE public.po_status SET current_stage=stage,receipt_type=COALESCE(row_data.receipt_type,'none'),received_quantity=row_data.received_quantity,total_quantity=row_data.total_quantity,receipt_unit=row_data.receipt_unit,receipt_date=row_data.receipt_date,remark=row_data.remark,invoice_number=row_data.invoice_number,invoice_date=row_data.invoice_date,invoice_pdf_path=row_data.invoice_pdf_path,invoice_filename=row_data.invoice_filename,custom_status_id=row_data.custom_status_id,updated_by=row_data.updated_by WHERE purchase_order_id=p_po_id;
 END IF;
END $$;