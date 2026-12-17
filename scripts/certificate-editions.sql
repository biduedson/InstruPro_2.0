BEGIN;

CREATE TEMP TABLE issuance_fixture (kind text PRIMARY KEY, id uuid DEFAULT gen_random_uuid());
INSERT INTO issuance_fixture (kind) VALUES ('manager'), ('technician'), ('approver'), ('observer'), ('outsider');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, CASE WHEN kind = 'manager' THEN 'admin' ELSE 'user' END, kind, 'Cargo de teste' FROM issuance_fixture;
GRANT ALL ON issuance_fixture TO authenticated;

CREATE FUNCTION pg_temp.record_signed_test_calibration(unit_key uuid, instrument_key uuid, execution_day date)
RETURNS uuid LANGUAGE sql AS $$
  SELECT public.finalize_calibration_execution(gen_random_uuid(), NULL, jsonb_build_object(
    'instrument_id', instrument_key, 'workspace_unit_id', unit_key, 'execution_date', execution_day,
    'technician', 'Fixture operator', 'company', 'Fixture', 'client', 'Client',
    'standard', 'Manual standard', 'traceability', 'Chain A', 'procedure', 'Comparison',
    'ambient_temperature', '21 C', 'humidity', '45%', 'observations', 'Original observation',
    'points', jsonb_agg(jsonb_build_object('reference', point, 'indicated', point, 'uncertainty', 0.1,
      'phase', 'As Found', 'cycle', cycle, 'signal', NULL))
  )) FROM (VALUES (0),(25),(50),(75),(100)) AS samples(point)
    CROSS JOIN (VALUES ('Ascendente'),('Descendente')) AS cycles(cycle);
$$;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  manager_id uuid := (SELECT id FROM issuance_fixture WHERE kind = 'manager');
  technician_id uuid := (SELECT id FROM issuance_fixture WHERE kind = 'technician');
  approver_id uuid := (SELECT id FROM issuance_fixture WHERE kind = 'approver');
  observer_id uuid := (SELECT id FROM issuance_fixture WHERE kind = 'observer');
  outsider_id uuid := (SELECT id FROM issuance_fixture WHERE kind = 'outsider');
  unit_key uuid;
  instrument_key uuid;
  personal_instrument uuid;
  first_calibration uuid;
  second_calibration uuid;
  personal_calibration uuid;
  pending_calibration uuid;
  issued_revision integer;
  first_number text;
  second_number text;
  original_payload jsonb;
  signed record;
  following record;
  today date := (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  unit_key := public.create_workspace_organization('Certificate fixture', 'Certificate unit');
  PERFORM public.invite_workspace_unit_member(unit_key, technician_id, 'technician');
  PERFORM public.invite_workspace_unit_member(unit_key, approver_id, 'approver');
  PERFORM public.invite_workspace_unit_member(unit_key, observer_id, 'viewer');

  PERFORM set_config('request.jwt.claim.sub', technician_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_key, 'ISSUE-01', 'Fixture', 'Lab', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO instrument_key;
  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES ('ISSUE-PERSONAL', 'Fixture', 'Lab', 'Pressão', 0, 100, 'bar', 1) RETURNING id INTO personal_instrument;
  first_calibration := pg_temp.record_signed_test_calibration(unit_key, instrument_key, today - 2);
  second_calibration := pg_temp.record_signed_test_calibration(unit_key, instrument_key, today - 1);
  personal_calibration := pg_temp.record_signed_test_calibration(NULL, personal_instrument, today);
  SELECT certificate_number, to_jsonb(calibration) INTO STRICT first_number, original_payload
    FROM public.calibrations AS calibration WHERE id = first_calibration;
  SELECT certificate_number INTO STRICT second_number FROM public.calibrations WHERE id = second_calibration;
  IF first_number !~ '^IP-[0-9]{4}-N[0-9]{10,}$' OR second_number !~ '^IP-[0-9]{4}-N[0-9]{10,}$'
    OR split_part(second_number, '-N', 2)::bigint <= split_part(first_number, '-N', 2)::bigint THEN
    RAISE EXCEPTION 'Certificate sequence was not allocated in increasing order';
  END IF;

  BEGIN
    PERFORM public.sign_calibration_certificate(first_calibration, unit_key, 0, '', '', true);
    RAISE EXCEPTION 'A technician signed a unit certificate';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  issued_revision := public.sign_calibration_certificate(personal_calibration, NULL, 0, '', 'Personal issue', true);
  IF issued_revision <> 1 THEN RAISE EXCEPTION 'Personal owner could not sign their certificate'; END IF;

  PERFORM set_config('request.jwt.claim.sub', approver_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  BEGIN
    PERFORM public.sign_calibration_certificate(first_calibration, unit_key, 0, '', '', false);
    RAISE EXCEPTION 'Signature did not require explicit confirmation';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  issued_revision := public.sign_calibration_certificate(first_calibration, unit_key, 0, '', 'First edition note', true);
  IF issued_revision <> 1 THEN RAISE EXCEPTION 'Unit approver could not sign'; END IF;
  SELECT * INTO STRICT signed FROM public.access_calibration_certificate_edition(first_calibration, unit_key, 1, 'open');
  IF signed.payload->>'signer_role' <> 'unit_approver' OR signed.payload->>'signer_id' <> approver_id::text
    OR signed.payload->'calibration' <> original_payload OR signed.payload->>'decision_rule' <> 'guarded_error_span_v1'
    OR signed.payload #>> '{calibration,ambient_temperature}' <> '21 C' THEN
    RAISE EXCEPTION 'Signed manifest did not preserve the original evidence';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  BEGIN
    PERFORM public.sign_calibration_certificate(first_calibration, unit_key, 0, '', '', true);
    RAISE EXCEPTION 'A stale review issued a duplicate revision';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    PERFORM public.sign_calibration_certificate(first_calibration, unit_key, 1, '', 'New note', true);
    RAISE EXCEPTION 'Revision was accepted without a reason';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  issued_revision := public.sign_calibration_certificate(first_calibration, unit_key, 1, 'Administrative correction', 'Second note', true);
  IF issued_revision <> 2 THEN RAISE EXCEPTION 'Second revision number is incorrect'; END IF;
  SELECT * INTO STRICT following FROM public.access_calibration_certificate_edition(first_calibration, unit_key, 2, 'print');
  IF following.payload->>'note' <> 'Second note' OR following.payload->>'reason' <> 'Administrative correction'
    OR following.payload->>'signer_role' <> 'organization_owner' OR following.payload->>'previous_fingerprint' <> signed.fingerprint
    OR following.fingerprint = signed.fingerprint OR following.payload->'calibration' <> original_payload
    OR NOT EXISTS (SELECT FROM public.access_calibration_certificate_edition(first_calibration, unit_key, 1, 'print')
      WHERE payload->>'note' = 'First edition note')
    OR NOT EXISTS (SELECT FROM public.workspace_audit_events WHERE entity_id = first_calibration
      AND event_kind = 'calibration_certificate_print_requested' AND details->>'revision' = '2')
    OR (SELECT count(*) FROM public.workspace_audit_events WHERE entity_id = first_calibration
      AND event_kind = 'calibration_certificate_signed') <> 2 THEN
    RAISE EXCEPTION 'Revision history, document integrity chain or audit is incomplete';
  END IF;

  PERFORM public.set_unit_calibration_review(unit_key, true);
  PERFORM set_config('request.jwt.claim.sub', technician_id::text, true);
  pending_calibration := pg_temp.record_signed_test_calibration(unit_key, instrument_key, today);
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  BEGIN
    PERFORM public.sign_calibration_certificate(pending_calibration, unit_key, 0, '', '', true);
    RAISE EXCEPTION 'A pending calibration was signed as released';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', observer_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  IF NOT EXISTS (SELECT revision FROM public.calibration_certificate_editions WHERE calibration_id = first_calibration AND revision = 2)
    OR NOT EXISTS (SELECT FROM public.access_calibration_certificate_edition(first_calibration, unit_key, 2, 'open'))
    OR EXISTS (SELECT FROM public.access_calibration_certificate_edition(first_calibration, NULL, 2, 'open')) THEN
    RAISE EXCEPTION 'Viewer did not receive the correct certificate scope';
  END IF;
  BEGIN
    PERFORM payload FROM public.calibration_certificate_editions WHERE calibration_id = first_calibration;
    RAISE EXCEPTION 'Direct reads bypassed audited integrity verification';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', outsider_id::text, true);
  IF EXISTS (SELECT revision FROM public.calibration_certificate_editions)
    OR EXISTS (SELECT FROM public.access_calibration_certificate_edition(first_calibration, unit_key, 1, 'print')) THEN
    RAISE EXCEPTION 'Certificate editions leaked across scopes';
  END IF;
  INSERT INTO issuance_fixture (kind, id) VALUES ('unit', unit_key), ('certificate', first_calibration);
END;
$$;

RESET ROLE;

DO $$
BEGIN
  BEGIN
    UPDATE public.calibration_certificate_editions SET fingerprint = repeat('0', 64)
      WHERE calibration_id = (SELECT id FROM issuance_fixture WHERE kind = 'certificate') AND revision = 2;
    RAISE EXCEPTION 'The edition mutation trigger did not protect the row';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

-- Simulate storage corruption as the fixture administrator and restore the guard immediately.
ALTER TABLE public.calibration_certificate_editions DISABLE TRIGGER keep_certificate_editions;
UPDATE public.calibration_certificate_editions SET payload = payload || ' '
  WHERE calibration_id = (SELECT id FROM issuance_fixture WHERE kind = 'certificate') AND revision = 2;
ALTER TABLE public.calibration_certificate_editions ENABLE TRIGGER keep_certificate_editions;

SET LOCAL ROLE authenticated;
DO $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', (SELECT id::text FROM issuance_fixture WHERE kind = 'manager'), true);
  BEGIN
    PERFORM public.access_calibration_certificate_edition((SELECT id FROM issuance_fixture WHERE kind = 'certificate'),
      (SELECT id FROM issuance_fixture WHERE kind = 'unit'), 2, 'print');
    RAISE EXCEPTION 'A modified manifest passed verification';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'certificate_integrity_failed' THEN RAISE; END IF;
  END;
END;
$$;

ROLLBACK;
