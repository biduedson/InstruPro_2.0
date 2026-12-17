BEGIN;

CREATE TEMP TABLE resume_accounts (label text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), role text NOT NULL);
INSERT INTO resume_accounts (label, role) VALUES ('author', 'admin'), ('member', 'user');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, role, label, 'Cargo de teste' FROM resume_accounts;
GRANT SELECT ON resume_accounts TO authenticated;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  author_id uuid := (SELECT id FROM resume_accounts WHERE label = 'author');
  member_id uuid := (SELECT id FROM resume_accounts WHERE label = 'member');
  target_unit uuid;
  instrument_key uuid;
  draft_key uuid := gen_random_uuid();
  batch_key uuid := gen_random_uuid();
  review_key uuid;
  pending_review_key uuid;
  certificate_key uuid;
  standard_key uuid;
  reference_key uuid;
  procedure_key uuid;
  revision_key uuid;
  action_time timestamptz;
  draft public.calibration_execution_drafts;
  original_payload jsonb;
  unit_payload jsonb;
  saved_points jsonb;
  csv_reading jsonb;
  simulator_capture jsonb;
  execution_day date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', author_id::text, true);
  target_unit := public.create_workspace_organization('Retomada de teste', 'Destino');
  PERFORM public.invite_workspace_unit_member(target_unit, member_id, 'technician');

  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES ('RESUME-EVIDENCE', 'Personal draft', 'Bench', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO instrument_key;
  INSERT INTO public.reference_standards (code, description, quantity, unit, range_min, range_max)
  VALUES ('RESUME-STD', 'Source reference', 'Pressão', 'bar', 0, 100) RETURNING id INTO standard_key;
  INSERT INTO public.reference_standard_certificates (
    standard_id, issuer, certificate_number, revision, issued_on, valid_until,
    quantity, unit, range_min, range_max, uncertainty, scope, traceability
  ) VALUES (
    standard_key, 'Lab', 'RESUME-REF', 1, execution_day - 1, execution_day + 1,
    'Pressão', 'bar', 0, 100, 0.05, 'Static pressure', 'Original chain'
  ) RETURNING id INTO reference_key;
  procedure_key := public.create_calibration_procedure('RESUME-PROC', 'Original method');
  SELECT id, updated_at INTO revision_key, action_time FROM public.calibration_procedure_revisions
    WHERE procedure_id = procedure_key AND revision = 1;
  PERFORM public.save_calibration_procedure_draft(revision_key, action_time,
    '{"title":"Original method","quantity":"Pressão","unit":"bar","range_min":0,"range_max":100,"method":"Comparison","acceptance_criteria":"Approved limit","responsible":"Lab lead"}');
  SELECT updated_at INTO action_time FROM public.calibration_procedure_revisions WHERE id = revision_key;
  PERFORM public.publish_calibration_procedure_revision(revision_key, action_time);

  SELECT jsonb_agg(jsonb_build_object('reference', point, 'indicated',
      CASE WHEN cycle = 'Ascendente' AND point IN (0,25,50) THEN NULL ELSE point END,
      'uncertainty', 0.2, 'phase', 'As Found', 'cycle', cycle, 'signal', NULL,
      'point_index', point / 25 + 1, 'repetition', 1) ORDER BY point, cycle)
    INTO saved_points FROM (VALUES (0), (25), (50), (75), (100)) AS samples(point)
      CROSS JOIN (VALUES ('Ascendente'), ('Descendente')) AS cycles(cycle);
  original_payload := jsonb_build_object(
    'instrument_id', instrument_key, 'execution_date', execution_day, 'points', saved_points,
    'technician', 'Original author', 'company', 'Fixture', 'client', 'Fixture',
    'reference_certificate_id', reference_key, 'procedure_revision_id', revision_key
  );
  draft := public.save_calibration_execution_draft(draft_key, NULL, original_payload);
  csv_reading := jsonb_build_object('position', 0, 'line', 2, 'indicated', 0, 'captured_at', clock_timestamp(),
    'target', '{"phase":"As Found","cycle":"Ascendente","reference":0,"point_index":1,"repetition":1}'::jsonb);
  PERFORM public.confirm_measurement_import(draft_key, draft.version, batch_key, 'bench.csv', NULL, 'bar',
    jsonb_build_array(csv_reading));

  simulator_capture := jsonb_build_object(
    'id', 'resume-frame', 'device', '{"id":"simulator-pressure"}'::jsonb, 'session_id', 'resume-test-session',
    'adapter', '{"id":"simulator","version":"1.0.0"}'::jsonb, 'protocol', 'simulator-json', 'transport', 'internal',
    'quantity', 'Pressão', 'role', 'indication', 'quality', 'valid', 'received_at', clock_timestamp(),
    'original', '{"value":2500,"unit":"kPa"}'::jsonb, 'normalized', '{"value":25,"unit":"bar"}'::jsonb
  );
  review_key := (public.stage_device_reading(draft_key, simulator_capture)->'review'->>'id')::uuid;
  IF (public.resolve_device_reading(review_key)).status <> 'confirmed' THEN
    RAISE EXCEPTION 'Device fixture failed to confirm its reading';
  END IF;
  simulator_capture := jsonb_set(jsonb_set(simulator_capture, '{id}', '"resume-pending"'), '{original,value}', '5000');
  pending_review_key := (public.stage_device_reading(draft_key, simulator_capture)->'review'->>'id')::uuid;

  SELECT * INTO STRICT draft FROM public.calibration_execution_drafts WHERE id = draft_key;
  original_payload := draft.payload;
  PERFORM public.transfer_personal_instrument(instrument_key, target_unit, true);
  SELECT * INTO STRICT draft FROM public.calibration_execution_drafts WHERE id = draft_key;
  IF NOT draft.carried_personal_evidence OR draft.payload <> original_payload OR draft.workspace_unit_id <> target_unit
    OR NOT EXISTS (SELECT FROM public.measurement_import_batches WHERE id = batch_key)
    OR NOT EXISTS (SELECT FROM public.device_reading_reviews WHERE id = review_key AND status = 'confirmed') THEN
    RAISE EXCEPTION 'Transfer failed to preserve the draft or its existing evidence';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', member_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(target_unit);
  IF EXISTS (SELECT FROM public.calibration_execution_drafts WHERE id = draft_key)
    OR EXISTS (SELECT FROM public.reference_standard_certificates WHERE id = reference_key)
    OR EXISTS (SELECT FROM public.calibration_procedure_revisions WHERE id = revision_key)
    OR EXISTS (SELECT FROM public.device_reading_reviews WHERE id = review_key) THEN
    RAISE EXCEPTION 'The unit membership exposed personal evidence';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', author_id::text, true);
  unit_payload := draft.payload || jsonb_build_object('workspace_unit_id', target_unit);
  BEGIN
    PERFORM public.save_calibration_execution_draft(draft_key, draft.version,
      jsonb_set(unit_payload, '{reference_certificate_id}', to_jsonb(gen_random_uuid())));
    RAISE EXCEPTION 'An unrelated reference was attached after transfer';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'unit_draft_personal_evidence_changed' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.save_calibration_execution_draft(draft_key, draft.version,
      jsonb_set(unit_payload, '{points,0,indicated}', '3'));
    RAISE EXCEPTION 'An imported value was changed without clearing its origin';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'unit_draft_personal_evidence_changed' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.save_calibration_execution_draft(gen_random_uuid(), NULL, unit_payload);
    RAISE EXCEPTION 'Carried evidence was attached to a new unit draft';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM <> 'unit_calibration_requires_manual_documents' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.resolve_device_reading(pending_review_key, 'Pending device capture');
    RAISE EXCEPTION 'An existing device review could be rewritten after transfer';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'unit_calibration_requires_manual_readings' THEN RAISE; END IF;
  END;

  unit_payload := jsonb_set(unit_payload, '{points,4,indicated}', '50');
  certificate_key := public.finalize_calibration_execution(draft_key, draft.version, unit_payload);
  IF NOT EXISTS (
    SELECT FROM public.calibrations WHERE id = certificate_key AND user_id = author_id AND workspace_unit_id = target_unit
      AND reference_snapshot->>'certificate_number' = 'RESUME-REF'
      AND procedure_snapshot->>'code' = 'RESUME-PROC'
      AND points#>'{0,indication_origin}' = original_payload#>'{points,0,indication_origin}'
      AND points#>'{2,indication_origin}' = original_payload#>'{points,2,indication_origin}'
      AND points#>'{4,indicated}' = '50'::jsonb
  ) THEN
    RAISE EXCEPTION 'Finalizing lost metadata, readings, or provenance';
  END IF;
END;
$$;

ROLLBACK;
