BEGIN;

DO $$
DECLARE
  operator_id uuid := (SELECT id FROM public.profiles WHERE display_name = 'operator');
  outsider_id uuid := (SELECT id FROM public.profiles WHERE display_name = 'outsider' ORDER BY id LIMIT 1);
  attachment_id uuid;
  order_id uuid;
  attachment_data bytea;
BEGIN
  SELECT file.id, file.work_order_id INTO STRICT attachment_id, order_id
    FROM public.work_order_attachments file WHERE file.file_name = 'inspection.pdf';
  IF NOT EXISTS (SELECT FROM auth.users WHERE id = operator_id AND email_confirmed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'The recovered synthetic identity is missing';
  END IF;

  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  SELECT file.content INTO STRICT attachment_data FROM public.download_work_order_file(order_id, attachment_id) AS file;
  IF attachment_data <> convert_to('%PDF-1.4 fixture', 'UTF8') THEN
    RAISE EXCEPTION 'The restored attachment differs for the authorized operator';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', outsider_id::text, true);
  IF EXISTS (SELECT FROM public.work_orders WHERE id = order_id)
    OR EXISTS (SELECT FROM public.download_work_order_file(order_id, attachment_id)) THEN
    RAISE EXCEPTION 'A recovered order or attachment leaked across units';
  END IF;
END;
$$;

ROLLBACK;
