BEGIN;

CREATE TEMP TABLE nonconformity_accounts (kind text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), role text NOT NULL);
INSERT INTO nonconformity_accounts (kind, role)
VALUES ('manager','admin'), ('operator','user'), ('reviewer','user'), ('outsider','user');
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
  outsider_id uuid := (SELECT id FROM nonconformity_accounts WHERE kind = 'outsider');
  unit_key uuid;
  instrument_key uuid;
  manually_blocked_key uuid;
  first_case uuid;
  second_case uuid;
  manual_case uuid;
  retest_key uuid;
  pending_failure_key uuid;
  execution_day date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  impact jsonb := '{"products":"Lot 20","processes":"Filling","area":"Bench","responsible":"Lead"}';
  treatment jsonb := jsonb_build_object(
    'containment', 'Removed from bench', 'cause', 'Damaged seal', 'corrective', 'Replaced seal',
    'preventive', 'Inspect seals before use', 'responsible', 'Bench lead', 'due_on', execution_day,
    'completed_on', execution_day - 1, 'evidence', 'Recorded seal inspection',
    'evidence_url', 'https://example.test/inspection'
  );
BEGIN
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  unit_key := public.create_workspace_organization('Treatment fixture', 'Treatment unit');
  PERFORM public.invite_workspace_unit_member(unit_key, operator_id, 'technician');
  PERFORM public.invite_workspace_unit_member(unit_key, reviewer_id, 'reviewer');
  PERFORM public.set_unit_nonconformity_policy(unit_key, true);

  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance, operational_status)
  VALUES (unit_key, 'NC-TREATMENT', 'Fixture', 'Lab', 'Pressão', 0, 100, 'bar', 1, 'Reserva') RETURNING id INTO instrument_key;
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance, operational_status)
  VALUES (unit_key, 'NC-MANUAL-BLOCK', 'Fixture', 'Lab', 'Pressão', 0, 100, 'bar', 1, 'Bloqueado') RETURNING id INTO manually_blocked_key;

  PERFORM pg_temp.record_nonconformity_calibration(unit_key, instrument_key, execution_day - 4, 3);
  PERFORM pg_temp.record_nonconformity_calibration(unit_key, instrument_key, execution_day - 3, 3);
  PERFORM pg_temp.record_nonconformity_calibration(unit_key, manually_blocked_key, execution_day - 3, 3);
  SELECT id INTO STRICT first_case FROM public.instrument_nonconformities WHERE instrument_id = instrument_key AND impact_until = execution_day - 4;
  SELECT id INTO STRICT second_case FROM public.instrument_nonconformities WHERE instrument_id = instrument_key AND impact_until = execution_day - 3;
  SELECT id INTO STRICT manual_case FROM public.instrument_nonconformities WHERE instrument_id = manually_blocked_key;
  IF (SELECT count(DISTINCT block_cycle_id) FROM public.instrument_nonconformities WHERE instrument_id = instrument_key) <> 1
    OR (SELECT count(*) FROM public.instrument_nonconformities WHERE instrument_id = instrument_key AND block_restore_status = 'Reserva') <> 2 THEN
    RAISE EXCEPTION 'Overlapping cases did not preserve the original operational state';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  BEGIN
    PERFORM public.close_instrument_nonconformity(first_case, 1, 'Efficacy verified');
    RAISE EXCEPTION 'Incomplete case was closed';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'nonconformity_treatment_incomplete' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', outsider_id::text, true);
  BEGIN
    PERFORM public.save_nonconformity_treatment(first_case, 1, treatment);
    RAISE EXCEPTION 'Outsider saved treatment';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  PERFORM public.assess_instrument_nonconformity(first_case, 1, impact);
  PERFORM public.assess_instrument_nonconformity(second_case, 1, impact);
  PERFORM public.assess_instrument_nonconformity(manual_case, 1, impact);
  PERFORM public.save_nonconformity_treatment(first_case, 2, treatment);
  PERFORM public.save_nonconformity_treatment(second_case, 2, treatment);
  PERFORM public.save_nonconformity_treatment(manual_case, 2, treatment);
  BEGIN
    PERFORM public.save_nonconformity_treatment(first_case, 2, treatment);
    RAISE EXCEPTION 'Stale treatment was saved';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'nonconformity_treatment_changed' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.close_instrument_nonconformity(first_case, 3, 'Efficacy verified');
    RAISE EXCEPTION 'Technician closed case';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM pg_temp.record_nonconformity_calibration(unit_key, instrument_key, execution_day - 2, 0);
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  BEGIN
    PERFORM public.close_instrument_nonconformity(first_case, 3, 'Efficacy verified');
    RAISE EXCEPTION 'Retest before treatment completion was accepted';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'nonconformity_approved_retest_required' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  retest_key := pg_temp.record_nonconformity_calibration(unit_key, instrument_key, execution_day, 0);
  PERFORM pg_temp.record_nonconformity_calibration(unit_key, manually_blocked_key, execution_day - 1, 0);

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  IF public.close_instrument_nonconformity(first_case, 3, 'Efficacy verified')
    OR NOT EXISTS (SELECT FROM public.instruments WHERE id = instrument_key AND operational_status = 'Bloqueado') THEN
    RAISE EXCEPTION 'Closure released an instrument with another case';
  END IF;
  IF NOT public.close_instrument_nonconformity(second_case, 3, 'Efficacy verified') THEN
    RAISE EXCEPTION 'Last case did not restore the operational state';
  END IF;
  IF NOT EXISTS (SELECT FROM public.instruments WHERE id = instrument_key AND operational_status = 'Reserva') THEN
    RAISE EXCEPTION 'Original operational status was lost';
  END IF;
  PERFORM public.set_unit_calibration_review(unit_key, true);
  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  pending_failure_key := pg_temp.record_nonconformity_calibration(unit_key, manually_blocked_key, execution_day, 3);
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  BEGIN
    PERFORM public.close_instrument_nonconformity(manual_case, 3, 'Efficacy verified');
    RAISE EXCEPTION 'Newer pending failure was ignored';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'nonconformity_pending_failure' THEN RAISE; END IF;
  END;
  PERFORM set_config('request.jwt.claim.sub', reviewer_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  PERFORM public.transition_calibration_review(pending_failure_key, 'pending_review', 'reject', 'Protocol invalidated');
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  IF public.close_instrument_nonconformity(manual_case, 3, 'Efficacy verified')
    OR NOT EXISTS (SELECT FROM public.instruments WHERE id = manually_blocked_key AND operational_status = 'Bloqueado') THEN
    RAISE EXCEPTION 'Closure removed a pre-existing manual block';
  END IF;
  IF NOT EXISTS (SELECT FROM public.instrument_nonconformities WHERE id = second_case AND state = 'closed'
    AND version = 4 AND treated_by = operator_id AND verified_by = manager_id AND verification_calibration_id = retest_key
    AND root_cause = 'Damaged seal' AND evidence_url = 'https://example.test/inspection') THEN
    RAISE EXCEPTION 'Treatment and verification evidence was not retained';
  END IF;
  BEGIN
    PERFORM public.save_nonconformity_treatment(second_case, 4, treatment);
    RAISE EXCEPTION 'Closed case was modified';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'nonconformity_treatment_changed' THEN RAISE; END IF;
  END;
  IF (SELECT count(*) FROM public.workspace_audit_events WHERE workspace_unit_id = unit_key AND entity_id = second_case
    AND event_kind IN ('nonconformity_treatment_saved', 'instrument_nonconformity_closed')) <> 2 THEN
    RAISE EXCEPTION 'Treatment and closure were not audited';
  END IF;
END;
$$;

ROLLBACK;
