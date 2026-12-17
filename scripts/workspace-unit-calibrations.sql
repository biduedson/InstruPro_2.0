BEGIN;

CREATE TEMP TABLE calibration_accounts (key text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), role text NOT NULL);
INSERT INTO calibration_accounts (key, role)
VALUES ('admin', 'admin'), ('tech', 'viewer'), ('viewer', 'user'), ('outside', 'user');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, role, 'Perfil de teste', 'Cargo de teste' FROM calibration_accounts;
GRANT SELECT ON calibration_accounts TO authenticated;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  admin_id uuid := (SELECT id FROM calibration_accounts WHERE key = 'admin');
  tech_id uuid := (SELECT id FROM calibration_accounts WHERE key = 'tech');
  viewer_id uuid := (SELECT id FROM calibration_accounts WHERE key = 'viewer');
  outside_id uuid := (SELECT id FROM calibration_accounts WHERE key = 'outside');
  first_unit uuid;
  second_unit uuid;
  instrument_key uuid;
  draft_key uuid := gen_random_uuid();
  personal_key uuid;
  result_key uuid;
  saved_draft public.calibration_execution_drafts;
  payload jsonb;
  old_payload jsonb;
  rejected_points jsonb;
  points jsonb;
  date_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  first_unit := public.create_workspace_organization('Laboratório', 'Unidade A');
  second_unit := public.create_workspace_unit((SELECT organization_id FROM public.workspace_units WHERE id = first_unit), 'Unidade B');
  PERFORM public.invite_workspace_unit_member(first_unit, tech_id, 'technician');
  PERFORM public.invite_workspace_unit_member(first_unit, viewer_id, 'viewer');
  PERFORM public.invite_workspace_unit_member(second_unit, outside_id, 'technician');

  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (first_unit, 'CAL-UNIT', 'Instrument started by admin', 'Bench', 'Pressão', 0, 100, 'bar', 1) RETURNING id INTO instrument_key;
  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES ('CAL-PERSONAL', 'Personal instrument', 'Bench', 'Pressão', 0, 100, 'bar', 1) RETURNING id INTO personal_key;

  SELECT jsonb_agg(jsonb_build_object('reference', n, 'indicated', n, 'uncertainty', 0.1, 'phase', 'As Found', 'cycle', cycle, 'signal', NULL)),
    jsonb_agg(jsonb_build_object('reference', n, 'indicated', n + 2, 'uncertainty', 0.1, 'phase', 'As Found', 'cycle', cycle, 'signal', NULL))
    INTO points, rejected_points
    FROM (VALUES (0), (25), (50), (75), (100)) AS samples(n)
    CROSS JOIN (VALUES ('Ascendente'), ('Descendente')) AS cycles(cycle);
  payload := jsonb_build_object('instrument_id', instrument_key, 'workspace_unit_id', first_unit, 'execution_date', date_today,
    'technician', 'Test', 'company', 'Test Company', 'client', 'Test Client', 'standard', 'Test Standard',
    'traceability', 'Test Traceability', 'procedure', 'Test Procedure', 'points', rejected_points);
  old_payload := payload || jsonb_build_object('points', points, 'execution_date', date_today - 2);

  INSERT INTO public.calibrations (instrument_id, certificate_number, execution_date, technician, standard, procedure, points)
  VALUES (personal_key, 'UNIT-FIXTURE-PERSONAL', date_today, 'Test', 'Test', 'Test', points);

  PERFORM set_config('request.jwt.claim.sub', tech_id::text, true);
  BEGIN
    PERFORM public.save_calibration_execution_draft(draft_key, NULL, payload);
    RAISE EXCEPTION 'Pending unit member could save a draft';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'execution_draft_instrument_unavailable' THEN RAISE; END IF;
  END;
  PERFORM public.accept_workspace_unit_invitation(first_unit);

  BEGIN
    PERFORM public.save_calibration_execution_draft(gen_random_uuid(), NULL,
      payload || jsonb_build_object('procedure_revision_id', gen_random_uuid()));
    RAISE EXCEPTION 'Personal procedure was accepted in the unit workflow';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM <> 'unit_calibration_requires_manual_documents' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO public.calibrations (instrument_id, certificate_number, execution_date, technician, standard, procedure, points)
    VALUES (instrument_key, 'UNIT-FIXTURE-DIRECT', date_today, 'Test', 'Test', 'Test', points);
    RAISE EXCEPTION 'Unit calibration could bypass draft finalization';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.save_calibration_execution_draft(gen_random_uuid(), NULL, payload - 'workspace_unit_id');
    RAISE EXCEPTION 'A personal form could save a shared draft';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'execution_draft_scope_changed' THEN RAISE; END IF;
  END;

  saved_draft := public.save_calibration_execution_draft(draft_key, NULL, payload);
  IF saved_draft.workspace_unit_id IS DISTINCT FROM first_unit OR saved_draft.user_id IS DISTINCT FROM tech_id THEN
    RAISE EXCEPTION 'Draft did not preserve scope and authorship';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  IF EXISTS (SELECT FROM public.calibration_execution_drafts WHERE id = draft_key) THEN
    RAISE EXCEPTION 'Unit administrator could see someone else''s draft';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', tech_id::text, true);
  result_key := public.finalize_calibration_execution(draft_key, saved_draft.version, payload);
  IF public.finalize_calibration_execution(draft_key, saved_draft.version, payload) IS DISTINCT FROM result_key THEN
    RAISE EXCEPTION 'Finalization retry created another record';
  END IF;
  IF NOT EXISTS (
    SELECT FROM public.calibrations c WHERE c.id = result_key AND c.workspace_unit_id = first_unit AND c.user_id = tech_id
      AND c.snapshot->>'tag' = 'CAL-UNIT' AND c.result = 'Reprovado'
  ) THEN
    RAISE EXCEPTION 'Shared result lost scope, original snapshot, or authorship';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  PERFORM public.finalize_calibration_execution(gen_random_uuid(), NULL, old_payload);
  IF (SELECT last_result FROM public.instruments WHERE id = instrument_key) IS DISTINCT FROM 'Reprovado' THEN
    RAISE EXCEPTION 'Retroactive approval by a different actor overwrote the newer result';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', viewer_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(first_unit);
  IF (SELECT count(*) FROM public.calibrations WHERE workspace_unit_id = first_unit) <> 2
    OR EXISTS (SELECT FROM public.calibrations WHERE instrument_id = personal_key)
    OR EXISTS (SELECT FROM public.calibration_execution_drafts WHERE id = draft_key) THEN
    RAISE EXCEPTION 'Viewer got incorrect visibility into shared or private records';
  END IF;
  BEGIN
    PERFORM public.save_calibration_execution_draft(gen_random_uuid(), NULL, payload);
    RAISE EXCEPTION 'Unit viewer could register a draft';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM <> 'execution_draft_instrument_unavailable' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', outside_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(second_unit);
  IF EXISTS (SELECT FROM public.calibrations WHERE id = result_key) THEN
    RAISE EXCEPTION 'Another unit could see the result';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  PERFORM public.revoke_workspace_unit_member(first_unit, tech_id);
  PERFORM set_config('request.jwt.claim.sub', tech_id::text, true);
  IF EXISTS (SELECT FROM public.calibrations WHERE id = result_key)
    OR EXISTS (SELECT FROM public.calibration_execution_drafts WHERE id = draft_key) THEN
    RAISE EXCEPTION 'Revoked author retained access';
  END IF;
END;
$$;

ROLLBACK;
