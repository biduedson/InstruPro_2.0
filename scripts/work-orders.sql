BEGIN;

CREATE TEMP TABLE order_accounts (kind text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), role text NOT NULL);
INSERT INTO order_accounts (kind, role) VALUES ('manager','admin'), ('operator','user'), ('viewer','user'), ('outsider','user');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, role, kind, 'Cargo de teste' FROM order_accounts;
GRANT SELECT ON order_accounts TO authenticated;

CREATE FUNCTION pg_temp.record_order_calibration(unit_key uuid, instrument_key uuid, execution_day date)
RETURNS uuid LANGUAGE sql AS $$
  SELECT public.finalize_calibration_execution(gen_random_uuid(), NULL, jsonb_build_object(
    'instrument_id', instrument_key, 'workspace_unit_id', unit_key, 'execution_date', execution_day,
    'technician', 'Fixture operator', 'company', 'Fixture', 'client', 'Fixture',
    'standard', 'Manual standard', 'traceability', 'Manual chain', 'procedure', 'Fixture method',
    'points', jsonb_agg(jsonb_build_object('reference', point, 'indicated', point, 'uncertainty', 0.1,
      'phase', 'As Found', 'cycle', cycle, 'signal', NULL))
  )) FROM (VALUES (0),(25),(50),(75),(100)) AS samples(point)
    CROSS JOIN (VALUES ('Ascendente'),('Descendente')) AS cycles(cycle);
$$;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  manager_id uuid := (SELECT id FROM order_accounts WHERE kind = 'manager');
  operator_id uuid := (SELECT id FROM order_accounts WHERE kind = 'operator');
  viewer_id uuid := (SELECT id FROM order_accounts WHERE kind = 'viewer');
  outsider_id uuid := (SELECT id FROM order_accounts WHERE kind = 'outsider');
  unit_key uuid;
  other_unit uuid;
  instrument_key uuid;
  other_instrument uuid;
  order_key uuid;
  other_order uuid;
  admin_order uuid;
  attachment_key uuid;
  selected_calibration uuid;
  wrong_calibration uuid;
  pending_calibration uuid;
  admin_calibration uuid;
  execution_day date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  pdf_payload text := encode(convert_to('%PDF-1.4 fixture', 'UTF8'), 'base64');
BEGIN
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  unit_key := public.create_workspace_organization('Order fixture', 'Calibration lab');
  other_unit := public.create_workspace_organization('Other fixture', 'Other lab');
  PERFORM public.invite_workspace_unit_member(unit_key, operator_id, 'technician');
  PERFORM public.invite_workspace_unit_member(unit_key, viewer_id, 'viewer');
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_key, 'WORK-1', 'Fixture', 'Lab', 'Pressão', 0, 100, 'bar', 1) RETURNING id INTO instrument_key;
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_key, 'WORK-2', 'Fixture', 'Lab', 'Pressão', 0, 100, 'bar', 1) RETURNING id INTO other_instrument;
  admin_calibration := pg_temp.record_order_calibration(unit_key, instrument_key, execution_day - 2);

  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  order_key := public.create_work_order(unit_key, instrument_key, 'Calibrate', 'Annual calibration', 'high', execution_day);
  selected_calibration := pg_temp.record_order_calibration(unit_key, instrument_key, execution_day - 1);
  wrong_calibration := pg_temp.record_order_calibration(unit_key, other_instrument, execution_day - 1);
  BEGIN
    PERFORM public.transition_work_order(order_key, 1, 'assign', '', operator_id);
    RAISE EXCEPTION 'Technician assigned their own order';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE public.work_orders SET state = 'completed' WHERE id = order_key;
    RAISE EXCEPTION 'A direct update bypassed the workflow';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.attach_work_order_file(order_key, 'spoof.pdf', 'application/pdf', encode(convert_to('text', 'UTF8'), 'base64'));
    RAISE EXCEPTION 'File signature mismatch was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  attachment_key := public.attach_work_order_file(order_key, 'inspection.pdf', 'application/pdf', pdf_payload);
  BEGIN
    PERFORM content FROM public.work_order_attachments WHERE id = attachment_key;
    RAISE EXCEPTION 'Attachment bytes were exposed by table selection';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  BEGIN
    PERFORM public.create_work_order(other_unit, instrument_key, 'Invalid order', 'Cross-unit instrument', 'low', execution_day);
    RAISE EXCEPTION 'Foreign instrument was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.transition_work_order(order_key, 1, 'assign', '', viewer_id);
    RAISE EXCEPTION 'Read-only member was assigned';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  PERFORM public.transition_work_order(order_key, 1, 'assign', '', operator_id);
  PERFORM public.set_unit_calibration_review(unit_key, true);

  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  pending_calibration := pg_temp.record_order_calibration(unit_key, instrument_key, execution_day);
  BEGIN
    PERFORM public.transition_work_order(order_key, 1, 'start', '');
    RAISE EXCEPTION 'Stale order version was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  PERFORM public.transition_work_order(order_key, 2, 'start', '');
  BEGIN
    PERFORM public.transition_work_order(order_key, 3, 'submit', 'Other instrument', NULL, wrong_calibration);
    RAISE EXCEPTION 'Wrong instrument calibration was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.transition_work_order(order_key, 3, 'submit', 'Pending review', NULL, pending_calibration);
    RAISE EXCEPTION 'Unreleased calibration was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  PERFORM public.transition_work_order(order_key, 3, 'submit', 'Execution record', NULL, selected_calibration);

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  PERFORM public.transition_work_order(order_key, 4, 'return', 'Include the inspection result');
  IF NOT EXISTS (SELECT FROM public.work_order_events WHERE work_order_id = order_key
    AND action = 'return' AND calibration_id = selected_calibration) THEN
    RAISE EXCEPTION 'Returning an order erased the calibration from its history';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  PERFORM public.transition_work_order(order_key, 5, 'submit', 'Inspection included', NULL, selected_calibration);
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  PERFORM public.transition_work_order(order_key, 6, 'approve', 'Reviewed with evidence');
  IF NOT EXISTS (SELECT FROM public.work_orders WHERE id = order_key AND state = 'completed' AND version = 7
    AND requester_id = operator_id AND executor_id = operator_id AND calibration_id = selected_calibration)
    OR (SELECT count(*) FROM public.work_order_events WHERE work_order_id = order_key) <> 8 THEN
    RAISE EXCEPTION 'Order completion or history is incomplete';
  END IF;
  admin_order := public.create_work_order(unit_key, instrument_key, 'Admin task', 'Check approval independence', 'normal', execution_day);
  PERFORM public.transition_work_order(admin_order, 1, 'assign', '', manager_id);
  PERFORM public.transition_work_order(admin_order, 2, 'start', '');
  PERFORM public.transition_work_order(admin_order, 3, 'submit', 'Execution record', NULL, admin_calibration);
  BEGIN
    PERFORM public.transition_work_order(admin_order, 4, 'approve', 'Self-approved');
    RAISE EXCEPTION 'An administrator approved their own service';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', viewer_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  IF EXISTS (SELECT FROM public.work_orders WHERE id = order_key) THEN
    RAISE EXCEPTION 'Unit reader could access a work order';
  END IF;
  BEGIN
    PERFORM public.download_work_order_file(order_key, attachment_key);
    RAISE EXCEPTION 'Unit reader could download evidence directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.create_work_order(unit_key, instrument_key, 'Viewer task', 'Authorization check', 'normal', execution_day);
    RAISE EXCEPTION 'Unit reader created an order';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  PERFORM public.change_workspace_unit_member_role(unit_key, viewer_id, 'auditor');
  PERFORM set_config('request.jwt.claim.sub', viewer_id::text, true);
  IF NOT EXISTS (SELECT FROM public.work_orders WHERE id = order_key)
    OR (SELECT content FROM public.download_work_order_file(order_key, attachment_key))
      IS DISTINCT FROM convert_to('%PDF-1.4 fixture', 'UTF8') THEN
    RAISE EXCEPTION 'Auditor could not consult authorized evidence after the role changed';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  other_order := public.create_work_order(unit_key, instrument_key, 'Additional task', 'Duplicate link check', 'urgent', execution_day);
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  PERFORM public.transition_work_order(other_order, 1, 'assign', '', operator_id);
  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  PERFORM public.transition_work_order(other_order, 2, 'start', '');
  BEGIN
    PERFORM public.transition_work_order(other_order, 3, 'submit', 'Repeated calibration', NULL, selected_calibration);
    RAISE EXCEPTION 'A calibration was reused across active orders';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  PERFORM public.transition_work_order(other_order, 3, 'cancel', 'Duplicate request');

  PERFORM set_config('request.jwt.claim.sub', outsider_id::text, true);
  IF EXISTS (SELECT FROM public.work_orders) OR EXISTS (SELECT FROM public.work_order_events)
    OR EXISTS (SELECT id FROM public.work_order_attachments)
    OR EXISTS (SELECT FROM public.download_work_order_file(order_key, attachment_key)) THEN
    RAISE EXCEPTION 'Order evidence leaked across units';
  END IF;
END;
$$;

ROLLBACK;
