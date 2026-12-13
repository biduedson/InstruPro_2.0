-- Run only against the synthetic pilot database.
SELECT jsonb_build_object(
  'auth_users', (SELECT count(*) FROM auth.users),
  'profiles', (SELECT count(*) FROM public.profiles),
  'instruments', (SELECT count(*) FROM public.instruments),
  'calibrations', (SELECT count(*) FROM public.calibrations),
  'editions', (SELECT count(*) FROM public.calibration_certificate_editions),
  'orders', (SELECT count(*) FROM public.work_orders),
  'attachments', (SELECT count(*) FROM public.work_order_attachments),
  'audit_events', (SELECT count(*) FROM public.workspace_audit_events),
  'offline_receipts', (SELECT count(*) FROM workspace_private.calibration_offline_receipts),
  'certificate_sequence', (SELECT last_value FROM workspace_private.calibration_certificate_sequence),
  'fingerprint', encode(sha256(convert_to(jsonb_build_array(
    (SELECT jsonb_agg(to_jsonb(row) ORDER BY row.id) FROM public.profiles row),
    (SELECT jsonb_agg(to_jsonb(row) ORDER BY row.id) FROM auth.users row),
    (SELECT jsonb_agg(to_jsonb(row) ORDER BY row.id) FROM public.instruments row),
    (SELECT jsonb_agg(to_jsonb(row) ORDER BY row.id) FROM public.calibrations row),
    (SELECT jsonb_agg(to_jsonb(row) ORDER BY row.calibration_id, row.revision) FROM public.calibration_certificate_editions row),
    (SELECT jsonb_agg(to_jsonb(row) ORDER BY row.id) FROM public.work_orders row),
    (SELECT jsonb_agg(to_jsonb(row) ORDER BY row.id) FROM public.work_order_attachments row),
    (SELECT jsonb_agg(to_jsonb(row) ORDER BY to_jsonb(row)::text) FROM public.workspace_audit_events row),
    (SELECT jsonb_agg(to_jsonb(row) ORDER BY row.actor_id, row.operation_id) FROM workspace_private.calibration_offline_receipts row)
  )::text, 'UTF8')), 'hex')
);
