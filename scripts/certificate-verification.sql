BEGIN;

CREATE TEMP TABLE verification_fixture (kind text PRIMARY KEY, id uuid DEFAULT gen_random_uuid());
INSERT INTO verification_fixture (kind) VALUES ('owner'), ('viewer'), ('outsider');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, CASE WHEN kind = 'owner' THEN 'admin' ELSE 'user' END, kind, 'Cargo de teste' FROM verification_fixture;
GRANT ALL ON verification_fixture TO authenticated;
GRANT SELECT ON verification_fixture TO anon;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner_id uuid := (SELECT id FROM verification_fixture WHERE kind = 'owner');
  viewer_id uuid := (SELECT id FROM verification_fixture WHERE kind = 'viewer');
  unit_key uuid;
  instrument_key uuid;
  certificate_key uuid;
  token_key uuid;
  readings jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  unit_key := public.create_workspace_organization('Verification fixture', 'Certificate unit');
  PERFORM public.invite_workspace_unit_member(unit_key, viewer_id, 'viewer');
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_key, 'VERIFY-01', 'Private instrument description', 'Lab', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO instrument_key;
  SELECT jsonb_agg(jsonb_build_object('reference', point, 'indicated', point, 'uncertainty', 0.1,
    'phase', 'As Found', 'cycle', cycle, 'signal', NULL)) INTO readings
  FROM (VALUES (0),(25),(50),(75),(100)) AS samples(point)
    CROSS JOIN (VALUES ('Ascendente'),('Descendente')) AS cycles(cycle);
  certificate_key := public.finalize_calibration_execution(gen_random_uuid(), NULL, jsonb_build_object(
    'instrument_id', instrument_key, 'workspace_unit_id', unit_key,
    'execution_date', (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date,
    'technician', 'Private technician', 'company', 'Private company', 'client', 'Confidential client',
    'standard', 'Manual standard', 'traceability', 'Chain A', 'procedure', 'Comparison', 'points', readings
  ));
  BEGIN
    PERFORM public.set_certificate_verification_link(certificate_key, unit_key, 1, true);
    RAISE EXCEPTION 'An unsigned calibration acquired a public verification code';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  PERFORM public.sign_calibration_certificate(certificate_key, unit_key, 0, '', 'Private note', true);
  IF EXISTS (SELECT token FROM public.calibration_certificate_verification_links) THEN
    RAISE EXCEPTION 'Signature automatically published a verification code';
  END IF;
  PERFORM public.set_certificate_verification_link(certificate_key, unit_key, 1, true);
  PERFORM public.set_certificate_verification_link(certificate_key, unit_key, 1, true);
  SELECT token INTO STRICT token_key FROM public.calibration_certificate_verification_links
    WHERE calibration_id = certificate_key AND revision = 1;
  IF (SELECT count(*) FROM public.workspace_audit_events WHERE entity_id = certificate_key
    AND event_kind = 'calibration_certificate_verification_changed') <> 1 THEN
    RAISE EXCEPTION 'Publication was not idempotent';
  END IF;
  INSERT INTO verification_fixture (kind, id) VALUES ('unit', unit_key), ('certificate', certificate_key), ('code1', token_key);

  PERFORM set_config('request.jwt.claim.sub', viewer_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  BEGIN
    PERFORM public.set_certificate_verification_link(certificate_key, unit_key, 1, false, token_key);
    RAISE EXCEPTION 'A viewer revoked a verification code';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', (SELECT id::text FROM verification_fixture WHERE kind = 'outsider'), true);
  IF EXISTS (SELECT token FROM public.calibration_certificate_verification_links) THEN
    RAISE EXCEPTION 'A different account discovered a verification code by listing';
  END IF;
END;
$$;

SET LOCAL ROLE anon;
DO $$
DECLARE
  code uuid := (SELECT id FROM verification_fixture WHERE kind = 'code1');
  result jsonb;
BEGIN
  SELECT to_jsonb(verified) INTO STRICT result FROM public.verify_calibration_certificate(code) AS verified;
  IF (SELECT array_agg(name ORDER BY name) FROM jsonb_object_keys(result) AS fields(name))
    <> ARRAY['certificate_number','fingerprint','revision','revision_status','signed_on']
    OR result->>'revision_status' <> 'current' OR result->>'revision' <> '1'
    OR result->>'fingerprint' !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'The public response included unauthorized fields or the wrong status';
  END IF;
  IF EXISTS (SELECT FROM public.verify_calibration_certificate(gen_random_uuid())) THEN
    RAISE EXCEPTION 'An unknown verification code returned a result';
  END IF;
  BEGIN
    PERFORM token FROM public.calibration_certificate_verification_links;
    RAISE EXCEPTION 'An anonymous account listed verification codes';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.access_calibration_certificate_edition((SELECT id FROM verification_fixture WHERE kind = 'certificate'),
      (SELECT id FROM verification_fixture WHERE kind = 'unit'), 1, 'open');
    RAISE EXCEPTION 'An anonymous account accessed the signed content';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  unit_key uuid := (SELECT id FROM verification_fixture WHERE kind = 'unit');
  certificate_key uuid := (SELECT id FROM verification_fixture WHERE kind = 'certificate');
  first_code uuid := (SELECT id FROM verification_fixture WHERE kind = 'code1');
  rotated_code uuid;
  second_code uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', (SELECT id::text FROM verification_fixture WHERE kind = 'owner'), true);
  PERFORM public.sign_calibration_certificate(certificate_key, unit_key, 1, 'Revision reason', 'Revision note', true);
  IF NOT EXISTS (SELECT FROM public.verify_calibration_certificate(first_code) WHERE revision_status = 'substituted')
    OR EXISTS (SELECT token FROM public.calibration_certificate_verification_links WHERE revision = 2) THEN
    RAISE EXCEPTION 'The first revision was not marked substituted or its permission carried over';
  END IF;

  PERFORM public.set_certificate_verification_link(certificate_key, unit_key, 1, false, first_code);
  IF EXISTS (SELECT FROM public.verify_calibration_certificate(first_code)) THEN
    RAISE EXCEPTION 'A revoked verification link still worked';
  END IF;
  PERFORM public.set_certificate_verification_link(certificate_key, unit_key, 1, true);
  PERFORM public.set_certificate_verification_link(certificate_key, unit_key, 2, true);
  SELECT token INTO STRICT rotated_code FROM public.calibration_certificate_verification_links
    WHERE calibration_id = certificate_key AND revision = 1;
  SELECT token INTO STRICT second_code FROM public.calibration_certificate_verification_links
    WHERE calibration_id = certificate_key AND revision = 2;
  BEGIN
    PERFORM public.set_certificate_verification_link(certificate_key, unit_key, 1, false, first_code);
    RAISE EXCEPTION 'A stale revoke invalidated the newly published code';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM <> 'certificate_verification_link_changed' THEN RAISE; END IF;
  END;
  IF rotated_code = first_code OR EXISTS (SELECT FROM public.verify_calibration_certificate(first_code))
    OR NOT EXISTS (SELECT FROM public.verify_calibration_certificate(rotated_code) WHERE revision_status = 'substituted')
    OR NOT EXISTS (SELECT FROM public.verify_calibration_certificate(second_code) WHERE revision_status = 'current') THEN
    RAISE EXCEPTION 'Revocation, rotation, or per-edition status failed';
  END IF;
  IF NOT EXISTS (SELECT FROM public.access_calibration_certificate_edition(certificate_key, unit_key, 1, 'open')
    WHERE payload->>'note' = 'Private note') THEN
    RAISE EXCEPTION 'The original edition was not accessible within the inventory';
  END IF;
  IF EXISTS (SELECT FROM public.workspace_audit_events WHERE event_kind = 'calibration_certificate_verification_changed'
    AND entity_id = certificate_key AND details ? 'token') THEN
    RAISE EXCEPTION 'A public token was copied into the audit history';
  END IF;
  INSERT INTO verification_fixture (kind, id) VALUES ('code2', second_code);
END;
$$;

RESET ROLE;
ALTER TABLE public.calibration_certificate_editions DISABLE TRIGGER keep_certificate_editions;
UPDATE public.calibration_certificate_editions SET payload = payload || ' '
  WHERE calibration_id = (SELECT id FROM verification_fixture WHERE kind = 'certificate') AND revision = 2;
ALTER TABLE public.calibration_certificate_editions ENABLE TRIGGER keep_certificate_editions;

SET LOCAL ROLE anon;
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.verify_calibration_certificate((SELECT id FROM verification_fixture WHERE kind = 'code2'))) THEN
    RAISE EXCEPTION 'An altered payload passed public verification';
  END IF;
END;
$$;

ROLLBACK;
