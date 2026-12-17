BEGIN;

CREATE TEMP TABLE offline_fixture (label text PRIMARY KEY, id uuid NOT NULL DEFAULT gen_random_uuid());
INSERT INTO offline_fixture (label) VALUES ('owner'), ('technician');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, CASE WHEN label = 'owner' THEN 'admin' ELSE 'user' END, label, 'Cargo de teste' FROM offline_fixture;
GRANT SELECT ON offline_fixture TO authenticated;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner_id uuid := (SELECT id FROM offline_fixture WHERE label = 'owner');
  technician_id uuid := (SELECT id FROM offline_fixture WHERE label = 'technician');
  instrument_id uuid;
  unit_id uuid;
  personal_instrument uuid;
  draft_id uuid := gen_random_uuid();
  operation_id uuid := gen_random_uuid();
  personal_operation uuid := gen_random_uuid();
  payload jsonb;
  personal_payload jsonb;
  standard_id uuid;
  reference_id uuid;
  execution_day date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  unit_id := public.create_workspace_organization('Offline fixture', 'Lab');
  PERFORM public.invite_workspace_unit_member(unit_id, technician_id, 'technician');

  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_id, 'OFFLINE-UNIT', 'Fixture', 'Bench', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO instrument_id;
  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES ('OFFLINE-PERSONAL', 'Fixture', 'Bench', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO personal_instrument;

  payload := jsonb_build_object('workspace_unit_id', unit_id, 'instrument_id', instrument_id,
    'execution_date', execution_day, 'points', '[{"reference":0,"phase":"As Found","cycle":"Ascendente","indicated":1,"uncertainty":0.1}]'::jsonb);

  PERFORM set_config('request.jwt.claim.sub', technician_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_id);
  IF public.sync_offline_calibration_draft(technician_id, operation_id, draft_id, NULL, payload) <> 1 THEN
    RAISE EXCEPTION 'Offline draft was not created';
  END IF;
  IF (public.save_calibration_execution_draft(draft_id, 1, payload || '{"observations":"updated online"}')).version <> 2 THEN
    RAISE EXCEPTION 'Newer online draft version was not saved';
  END IF;
  IF public.sync_offline_calibration_draft(technician_id, operation_id, draft_id, NULL, payload) <> 1 THEN
    RAISE EXCEPTION 'Replay did not return the original receipt';
  END IF;
  IF (SELECT version FROM public.calibration_execution_drafts WHERE id = draft_id) <> 2 THEN
    RAISE EXCEPTION 'Replay overwrote a newer draft';
  END IF;
  BEGIN
    PERFORM public.sync_offline_calibration_draft(technician_id, operation_id, draft_id, NULL, payload || '{"observations":"mutated"}');
    RAISE EXCEPTION 'Reused operation accepted new content';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'offline_operation_mismatch' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.sync_offline_calibration_draft(technician_id, gen_random_uuid(), draft_id, 1, payload);
    RAISE EXCEPTION 'Stale version was accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'execution_draft_conflict' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  BEGIN
    PERFORM public.sync_offline_calibration_draft(technician_id, operation_id, draft_id, NULL, payload);
    RAISE EXCEPTION 'Another account could replay the operation';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'execution_draft_auth_required' THEN RAISE; END IF;
  END;
  PERFORM public.revoke_workspace_unit_member(unit_id, technician_id);
  PERFORM set_config('request.jwt.claim.sub', technician_id::text, true);
  BEGIN
    PERFORM public.sync_offline_calibration_draft(technician_id, operation_id, draft_id, NULL, payload);
    RAISE EXCEPTION 'Revoked member could replay the operation';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'execution_draft_instrument_unavailable' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  INSERT INTO public.reference_standards (code, description, quantity, unit, range_min, range_max)
  VALUES ('OFFLINE-STD', 'Reference standard', 'Pressão', 'bar', 0, 100) RETURNING id INTO standard_id;
  INSERT INTO public.reference_standard_certificates (
    standard_id, issuer, certificate_number, revision, issued_on, valid_until,
    quantity, unit, range_min, range_max, uncertainty, scope, traceability
  ) VALUES (standard_id, 'Lab', 'OFFLINE-REF', 1, execution_day - 1, execution_day + 1,
    'Pressão', 'bar', 0, 100, 0.05, 'Pressure', 'Traceability') RETURNING id INTO reference_id;
  personal_payload := (payload - 'workspace_unit_id') || jsonb_build_object(
    'instrument_id', personal_instrument, 'reference_certificate_id', reference_id);
  IF public.sync_offline_calibration_draft(owner_id, personal_operation, gen_random_uuid(), NULL, personal_payload) <> 1 THEN
    RAISE EXCEPTION 'Valid personal reference was rejected';
  END IF;

  BEGIN
    PERFORM public.sync_offline_calibration_draft(owner_id, gen_random_uuid(), gen_random_uuid(), NULL,
      personal_payload || jsonb_build_object('procedure_revision_id', gen_random_uuid()));
    RAISE EXCEPTION 'Unavailable procedure was accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'procedure_revision_unavailable' THEN RAISE; END IF;
  END;
  PERFORM public.invalidate_reference_certificate(reference_id, 'Offline fixture rejects obsolete evidence');
  BEGIN
    PERFORM public.sync_offline_calibration_draft(owner_id, gen_random_uuid(), gen_random_uuid(), NULL, personal_payload);
    RAISE EXCEPTION 'Invalidated reference was accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'reference_certificate_invalidated' THEN RAISE; END IF;
  END;
END;
$$;

ROLLBACK;
