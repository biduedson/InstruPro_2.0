BEGIN;

CREATE TEMP TABLE nonconformity_accounts (kind text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), role text NOT NULL);
INSERT INTO nonconformity_accounts (kind, role)
VALUES ('manager','admin'), ('operator','user'), ('reviewer','user'), ('approver','user'), ('outsider','user');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, role, kind, 'Cargo de teste' FROM nonconformity_accounts;
GRANT SELECT ON nonconformity_accounts TO authenticated;

CREATE FUNCTION pg_temp.record_nonconformity_calibration(
  unit_key uuid, instrument_key uuid, execution_day date, delta numeric
) RETURNS uuid LANGUAGE sql AS $$
  SELECT public.finalize_calibration_execution(gen_random_uuid(), NULL, jsonb_build_object(
    'instrument_id', instrument_key, 'workspace_unit_id', unit_key, 'execution_date', execution_day,
    'technician', 'Fixture operator', 'company', 'Fixture', 'client', 'Fixture',
    'standard', 'Manual standard', 'traceability', 'Manual chain', 'procedure', 'Manual method',
    'points', jsonb_agg(jsonb_build_object('reference', point, 'indicated', point + delta, 'uncertainty', 0.1,
      'phase', 'As Found', 'cycle', cycle, 'signal', NULL))
  )) FROM (VALUES (0),(25),(50),(75),(100)) AS samples(point)
    CROSS JOIN (VALUES ('Ascendente'),('Descendente')) AS cycles(cycle);
$$;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  manager_id uuid := (SELECT id FROM nonconformity_accounts WHERE kind = 'manager');
  operator_id uuid := (SELECT id FROM nonconformity_accounts WHERE kind = 'operator');
  reviewer_id uuid := (SELECT id FROM nonconformity_accounts WHERE kind = 'reviewer');
  approver_id uuid := (SELECT id FROM nonconformity_accounts WHERE kind = 'approver');
  outsider_id uuid := (SELECT id FROM nonconformity_accounts WHERE kind = 'outsider');
  unit_key uuid;
  instrument_key uuid;
  reviewed_instrument uuid;
  approved_key uuid;
  failed_key uuid;
  pending_key uuid;
  case_key uuid;
  execution_day date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  affected jsonb := '{"products":"Lot 20","processes":"Filling","area":"Bench 1","responsible":"Shift lead"}';
BEGIN
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  unit_key := public.create_workspace_organization('Rejection fixture', 'Nonconformity unit');
  PERFORM public.invite_workspace_unit_member(unit_key, operator_id, 'technician');
  PERFORM public.invite_workspace_unit_member(unit_key, reviewer_id, 'reviewer');
  PERFORM public.invite_workspace_unit_member(unit_key, approver_id, 'approver');

  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit,
    tolerance, operational_status, responsible)
  VALUES (unit_key, 'NC-IMMEDIATE', 'Fixture', 'Lab', 'Pressão', 0, 100, 'bar', 1, 'Em serviço', 'Lab lead')
  RETURNING id INTO instrument_key;
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_key, 'NC-REVIEWED', 'Fixture', 'Lab', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO reviewed_instrument;
  PERFORM pg_temp.record_nonconformity_calibration(unit_key, instrument_key, execution_day - 5, 3);
  IF EXISTS (SELECT FROM public.instrument_nonconformities WHERE instrument_id = instrument_key)
    OR NOT EXISTS (SELECT FROM public.instruments WHERE id = instrument_key AND operational_status = 'Em serviço') THEN
    RAISE EXCEPTION 'Rejection activated a disabled policy';
  END IF;
  approved_key := pg_temp.record_nonconformity_calibration(unit_key, instrument_key, execution_day - 3, 0);

  BEGIN
    PERFORM public.set_unit_nonconformity_policy(unit_key, true);
    RAISE EXCEPTION 'Technician could change the unit policy';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  PERFORM public.set_unit_nonconformity_policy(unit_key, true);
  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  failed_key := pg_temp.record_nonconformity_calibration(unit_key, instrument_key, execution_day - 1, 3);

  SELECT id INTO STRICT case_key FROM public.instrument_nonconformities WHERE calibration_id = failed_key
    AND previous_calibration_id = approved_key AND impact_from = execution_day - 3 AND impact_until = execution_day - 1
    AND state = 'open' AND affected_area = 'Lab' AND affected_responsible = 'Lab lead';
  IF NOT EXISTS (SELECT FROM public.instruments WHERE id = instrument_key AND operational_status = 'Bloqueado') THEN
    RAISE EXCEPTION 'A released rejection did not block the instrument';
  END IF;
  PERFORM pg_temp.record_nonconformity_calibration(unit_key, instrument_key, execution_day, 0);
  BEGIN
    UPDATE public.instruments SET operational_status = 'Em serviço' WHERE id = instrument_key;
    RAISE EXCEPTION 'An edit released an unresolved instrument';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'instrument_has_open_nonconformity' THEN RAISE; END IF;
  END;
  PERFORM public.assess_instrument_nonconformity(case_key, 1, affected);
  IF NOT EXISTS (SELECT FROM public.instrument_nonconformities WHERE id = case_key AND version = 2 AND assessed_by = operator_id
    AND affected_products = 'Lot 20' AND affected_processes = 'Filling' AND affected_area = 'Bench 1' AND affected_responsible = 'Shift lead') THEN
    RAISE EXCEPTION 'Impact evidence was not stored';
  END IF;
  BEGIN
    PERFORM public.assess_instrument_nonconformity(case_key, 1, affected);
    RAISE EXCEPTION 'A stale impact form overwrote the evaluation';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', outsider_id::text, true);
  IF EXISTS (SELECT FROM public.instrument_nonconformities) THEN RAISE EXCEPTION 'Cases leaked between units'; END IF;
  BEGIN
    PERFORM public.assess_instrument_nonconformity(case_key, 2, affected);
    RAISE EXCEPTION 'An unrelated account updated a case';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  PERFORM public.set_unit_calibration_review(unit_key, true);
  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  pending_key := pg_temp.record_nonconformity_calibration(unit_key, reviewed_instrument, execution_day, 3);
  IF EXISTS (SELECT FROM public.instrument_nonconformities WHERE calibration_id = pending_key)
    OR EXISTS (SELECT FROM public.instruments WHERE id = reviewed_instrument AND operational_status = 'Bloqueado') THEN
    RAISE EXCEPTION 'A pending calibration blocked a unit instrument';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', reviewer_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  PERFORM public.transition_calibration_review(pending_key, 'pending_review', 'accept', 'Evidence checked');
  PERFORM set_config('request.jwt.claim.sub', approver_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  PERFORM public.transition_calibration_review(pending_key, 'pending_approval', 'accept', 'Failure confirmed');
  IF EXISTS (SELECT FROM public.instrument_nonconformities WHERE calibration_id = pending_key) THEN
    RAISE EXCEPTION 'Calibration approval granted access to nonconformity management';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  IF NOT EXISTS (SELECT FROM public.instrument_nonconformities WHERE calibration_id = pending_key
    AND impact_from IS NULL AND previous_calibration_id IS NULL AND opened_by = approver_id)
    OR NOT EXISTS (SELECT FROM public.instruments WHERE id = reviewed_instrument AND operational_status = 'Bloqueado') THEN
    RAISE EXCEPTION 'Approving a failed calibration did not open the case and block the instrument';
  END IF;

  IF (SELECT count(*) FROM public.workspace_audit_events WHERE workspace_unit_id = unit_key
    AND event_kind = 'instrument_nonconformity_opened') <> 2
    OR NOT EXISTS (SELECT FROM public.workspace_audit_events WHERE workspace_unit_id = unit_key
      AND event_kind = 'nonconformity_impact_updated' AND entity_id = case_key) THEN
    RAISE EXCEPTION 'Nonconformity audit history is incomplete';
  END IF;
END;
$$;

ROLLBACK;
