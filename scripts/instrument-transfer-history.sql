BEGIN;

CREATE TEMP TABLE history_accounts (label text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), role text NOT NULL);
INSERT INTO history_accounts (label, role)
VALUES ('admin', 'admin'), ('owner', 'user'), ('reader', 'user'), ('outsider', 'user');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, role, label, 'Cargo de teste' FROM history_accounts;
GRANT SELECT ON history_accounts TO authenticated;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  admin_id uuid := (SELECT id FROM history_accounts WHERE label = 'admin');
  owner_id uuid := (SELECT id FROM history_accounts WHERE label = 'owner');
  reader_id uuid := (SELECT id FROM history_accounts WHERE label = 'reader');
  outsider_id uuid := (SELECT id FROM history_accounts WHERE label = 'outsider');
  target_unit uuid;
  source_instrument uuid;
  blocked_instrument uuid;
  draft_id uuid := gen_random_uuid();
  blocked_draft_id uuid := gen_random_uuid();
  reference_id uuid;
  standard_key uuid;
  calibration_key uuid;
  finalized_key uuid;
  original_certificate jsonb;
  manual_payload jsonb;
  points jsonb;
  resumed public.calibration_execution_drafts;
  execution_day date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  target_unit := public.create_workspace_organization('Teste de transferência', 'Destino');
  PERFORM public.invite_workspace_unit_member(target_unit, owner_id, 'technician');
  PERFORM public.invite_workspace_unit_member(target_unit, reader_id, 'viewer');

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(target_unit);
  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES ('HISTORY', 'Personal history', 'Bench', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO source_instrument;
  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES ('LINKED-DRAFT', 'Personal reference draft', 'Bench', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO blocked_instrument;

  INSERT INTO public.reference_standards (code, description, quantity, unit, range_min, range_max)
  VALUES ('ORIGIN-STD', 'Source reference', 'Pressão', 'bar', 0, 120) RETURNING id INTO standard_key;
  INSERT INTO public.reference_standard_certificates (
    standard_id, issuer, certificate_number, revision, issued_on, valid_until, quantity, unit,
    range_min, range_max, uncertainty, scope, traceability
  ) VALUES (
    standard_key, 'Lab', 'ORIGIN-REF', 1, execution_day - 1, execution_day + 1, 'Pressão', 'bar',
    0, 100, 0.05, 'Static pressure', 'Original chain'
  ) RETURNING id INTO reference_id;

  SELECT jsonb_agg(jsonb_build_object('reference', n, 'indicated', n, 'uncertainty', 0.5,
      'phase', 'As Found', 'cycle', cycle, 'signal', NULL))
    INTO points FROM (VALUES (0), (25), (50), (75), (100)) AS samples(n)
    CROSS JOIN (VALUES ('Ascendente'), ('Descendente')) AS cycles(cycle);
  manual_payload := jsonb_build_object(
    'instrument_id', source_instrument, 'execution_date', execution_day, 'points', points,
    'technician', 'Original author', 'company', 'Fixture', 'client', 'Fixture',
    'standard', 'Manual standard', 'traceability', 'Manual chain', 'procedure', 'Manual method'
  );
  INSERT INTO public.calibrations (
    instrument_id, certificate_number, execution_date, technician, standard, procedure, points,
    reference_certificate_id
  ) VALUES (
    source_instrument, 'HISTORY-TRANSFER-CERT', execution_day, 'Original author', 'Original standard',
    'Original method', points, reference_id
  ) RETURNING id, to_jsonb(calibrations) - 'workspace_unit_id' INTO calibration_key, original_certificate;
  PERFORM public.save_calibration_execution_draft(draft_id, NULL, manual_payload);
  PERFORM public.save_calibration_execution_draft(blocked_draft_id, NULL,
    manual_payload || jsonb_build_object('instrument_id', blocked_instrument, 'reference_certificate_id', reference_id));

  BEGIN
    PERFORM public.transfer_personal_instrument(source_instrument, target_unit, false);
    RAISE EXCEPTION 'Transfer accepted a history without confirmation';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'instrument_transfer_has_calibration_records' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.transfer_personal_instrument(blocked_instrument, target_unit, false);
    RAISE EXCEPTION 'An open draft with personal evidence was transferred without confirmation';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'instrument_transfer_has_calibration_records' THEN RAISE; END IF;
  END;
  IF NOT EXISTS (SELECT FROM public.instruments WHERE id = blocked_instrument AND workspace_unit_id IS NULL)
    OR NOT EXISTS (SELECT FROM public.calibration_execution_drafts
      WHERE id = blocked_draft_id AND version = 1 AND workspace_unit_id IS NULL)
    OR EXISTS (SELECT FROM public.instrument_events WHERE kind = 'transferred'
      AND instrument_id IN (blocked_instrument, source_instrument)) THEN
    RAISE EXCEPTION 'Rejected transfer left a partial scope change or event';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', reader_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(target_unit);
  IF EXISTS (SELECT FROM public.calibrations WHERE id = calibration_key) THEN
    RAISE EXCEPTION 'Member saw personal history before transfer';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  PERFORM public.transfer_personal_instrument(source_instrument, target_unit, true);
  PERFORM public.transfer_personal_instrument(source_instrument, target_unit, true);
  IF (SELECT count(*) FROM public.instrument_events WHERE instrument_id = source_instrument AND kind = 'transferred') <> 1
    OR NOT EXISTS (SELECT FROM public.calibration_execution_drafts WHERE id = draft_id
      AND workspace_unit_id = target_unit AND user_id = owner_id AND version = 2 AND payload = manual_payload) THEN
    RAISE EXCEPTION 'Transfer retry duplicated the event or lost the draft';
  END IF;
  BEGIN
    PERFORM public.save_calibration_execution_draft(draft_id, 1, manual_payload);
    RAISE EXCEPTION 'Old personal form could still write after the transfer';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'execution_draft_scope_changed' THEN RAISE; END IF;
  END;
  resumed := public.save_calibration_execution_draft(draft_id, 2,
    manual_payload || jsonb_build_object('workspace_unit_id', target_unit, 'observations', 'Continued in the unit'));
  IF resumed.version <> 3 OR resumed.payload->>'observations' <> 'Continued in the unit' THEN
    RAISE EXCEPTION 'The original author cannot resume the draft';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', reader_id::text, true);
  IF NOT EXISTS (
    SELECT FROM public.calibrations AS certificate WHERE id = calibration_key AND workspace_unit_id = target_unit
      AND (to_jsonb(certificate) - 'workspace_unit_id') = original_certificate
      AND reference_snapshot->>'certificate_number' = 'ORIGIN-REF'
  ) OR EXISTS (SELECT FROM public.reference_standard_certificates WHERE id = reference_id)
    OR EXISTS (SELECT FROM public.calibration_execution_drafts WHERE id = draft_id) THEN
    RAISE EXCEPTION 'The member cannot read the historical snapshot or private records were shared';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', outsider_id::text, true);
  IF EXISTS (SELECT FROM public.instruments WHERE id = source_instrument)
    OR EXISTS (SELECT FROM public.calibrations WHERE id = calibration_key)
    OR EXISTS (SELECT FROM public.calibration_execution_drafts WHERE id = draft_id) THEN
    RAISE EXCEPTION 'Unrelated account saw transferred history';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  finalized_key := public.finalize_calibration_execution(draft_id, resumed.version,
    resumed.payload || jsonb_build_object('workspace_unit_id', target_unit));
  IF NOT EXISTS (SELECT FROM public.calibrations
    WHERE id = finalized_key AND workspace_unit_id = target_unit AND user_id = owner_id)
    OR NOT EXISTS (SELECT FROM public.calibration_execution_drafts
      WHERE id = draft_id AND calibration_id = finalized_key) THEN
    RAISE EXCEPTION 'The transferred draft could not be finalized under its new scope';
  END IF;
END;
$$;

ROLLBACK;
