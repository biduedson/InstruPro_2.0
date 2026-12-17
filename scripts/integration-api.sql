BEGIN;

CREATE TEMP TABLE integration_fixture (label text PRIMARY KEY, id uuid NOT NULL DEFAULT gen_random_uuid());
INSERT INTO integration_fixture (label) VALUES ('owner_a'), ('owner_b'), ('viewer');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, CASE WHEN label = 'viewer' THEN 'user' ELSE 'admin' END, label, 'Cargo de teste' FROM integration_fixture;
GRANT ALL ON integration_fixture TO authenticated;
GRANT SELECT ON integration_fixture TO anon;

CREATE FUNCTION pg_temp.integration_fixture_hash(fixture_char text)
RETURNS text LANGUAGE sql AS $$ SELECT encode(sha256(convert_to('cal_v1_' || repeat(fixture_char, 43), 'UTF8')), 'hex') $$;

CREATE FUNCTION pg_temp.record_integration_calibration(unit_key uuid, instrument_key uuid, executed_on date)
RETURNS uuid LANGUAGE sql AS $$
  SELECT public.finalize_calibration_execution(gen_random_uuid(), NULL, jsonb_build_object(
    'instrument_id', instrument_key, 'workspace_unit_id', unit_key, 'execution_date', executed_on,
    'technician', 'Fixture operator', 'company', 'Fixture', 'client', 'Restricted client',
    'standard', 'Manual standard', 'traceability', 'Chain', 'procedure', 'Comparison',
    'points', jsonb_agg(jsonb_build_object('reference', point, 'indicated', point, 'uncertainty', 0.1,
      'phase', 'As Found', 'cycle', cycle, 'signal', NULL))
  )) FROM (VALUES (0),(25),(50),(75),(100)) AS samples(point)
    CROSS JOIN (VALUES ('Ascendente'),('Descendente')) AS cycles(cycle);
$$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  unit_a uuid;
  unit_b uuid;
  work_instrument uuid;
  work_instrument_b uuid;
  current_day date := (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date;
  primary_key uuid;
  orders_key uuid;
  quota_key uuid;
  expired_key uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', (SELECT id::text FROM integration_fixture WHERE label = 'owner_a'), true);
  unit_a := public.create_workspace_organization('Integration A', 'Production');
  PERFORM public.invite_workspace_unit_member(unit_a, (SELECT id FROM integration_fixture WHERE label = 'viewer'), 'viewer');
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_a, 'A-01', 'Fixture', 'Lab', 'Pressão', 0, 100, 'bar', 1) RETURNING id INTO work_instrument;
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_a, 'A-02', 'Fixture', 'Lab', 'Pressão', 0, 100, 'bar', 1);
  PERFORM pg_temp.record_integration_calibration(unit_a, work_instrument, current_day - 1);
  PERFORM public.set_unit_calibration_review(unit_a, true);
  PERFORM pg_temp.record_integration_calibration(unit_a, work_instrument, current_day);
  PERFORM public.create_work_order(unit_a, work_instrument, 'Inspection A', 'Restricted order details', 'normal', current_day);
  primary_key := public.create_integration_credential(unit_a, 'Inventory and quality', pg_temp.integration_fixture_hash('A'),
    ARRAY['instrumentos:read', 'calibracoes:read'], 90);
  orders_key := public.create_integration_credential(unit_a, 'CMMS', pg_temp.integration_fixture_hash('B'), ARRAY['ordens-servico:read'], 30);
  quota_key := public.create_integration_credential(unit_a, 'Quota test', pg_temp.integration_fixture_hash('C'), ARRAY['instrumentos:read'], 30);
  expired_key := public.create_integration_credential(unit_a, 'Old key', pg_temp.integration_fixture_hash('D'), ARRAY['instrumentos:read'], 1);

  PERFORM set_config('request.jwt.claim.sub', (SELECT id::text FROM integration_fixture WHERE label = 'owner_b'), true);
  unit_b := public.create_workspace_organization('Integration B', 'Production');
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_b, 'B-01', 'Fixture outside scope', 'Lab', 'Pressão', 0, 100, 'bar', 1) RETURNING id INTO work_instrument_b;
  PERFORM pg_temp.record_integration_calibration(unit_b, work_instrument_b, current_day - 1);
  PERFORM public.create_work_order(unit_b, work_instrument_b, 'Inspection B', 'Outside scope', 'normal', current_day);

  BEGIN
    PERFORM public.revoke_integration_credential(unit_a, primary_key);
    RAISE EXCEPTION 'Another organization revoked a credential';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', (SELECT id::text FROM integration_fixture WHERE label = 'viewer'), true);
  PERFORM public.accept_workspace_unit_invitation(unit_a);
  IF EXISTS (SELECT id FROM public.integration_credentials) THEN
    RAISE EXCEPTION 'A viewer listed integration credentials';
  END IF;
  BEGIN
    PERFORM public.create_integration_credential(unit_a, 'Invalid manager', pg_temp.integration_fixture_hash('E'),
      ARRAY['instrumentos:read'], 30);
    RAISE EXCEPTION 'A viewer issued an integration credential';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  INSERT INTO integration_fixture (label,id) VALUES ('unit_a',unit_a), ('unit_b',unit_b), ('primary_key',primary_key),
    ('orders_key',orders_key), ('quota_key',quota_key), ('expired_key',expired_key);
END;
$$;

RESET ROLE;
UPDATE public.integration_credentials SET expires_at = clock_timestamp() - interval '1 day'
  WHERE id = (SELECT id FROM integration_fixture WHERE label = 'expired_key');

SET LOCAL ROLE anon;
DO $$
DECLARE
  page_one jsonb;
  page_two jsonb;
  result jsonb;
  blocked jsonb;
  cursor_id uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '', true);
  page_one := public.read_integration_v1('cal_v1_' || repeat('A',43), 'instrumentos', NULL, 1);
  cursor_id := (page_one->>'next_cursor')::uuid;
  page_two := public.read_integration_v1('cal_v1_' || repeat('A',43), 'instrumentos', cursor_id, 1);
  IF page_one->>'status' <> '200' OR page_two->>'status' <> '200' OR cursor_id IS NULL
    OR jsonb_array_length(page_one->'items') <> 1 OR jsonb_array_length(page_two->'items') <> 1
    OR page_one #>> '{items,0,tag}' NOT IN ('A-01','A-02') OR page_two #>> '{items,0,tag}' NOT IN ('A-01','A-02')
    OR page_one #>> '{items,0,id}' = page_two #>> '{items,0,id}' OR page_two->>'next_cursor' IS NOT NULL
    OR page_one #> '{items,0}' ?| ARRAY['user_id','workspace_unit_id','technician','serial_number'] THEN
    RAISE EXCEPTION 'Scoped instrument pagination or field allowlist is incorrect';
  END IF;

  result := public.read_integration_v1('cal_v1_' || repeat('A',43), 'calibracoes');
  IF result->>'status' <> '200' OR jsonb_array_length(result->'items') <> 1
    OR NOT (result #> '{items,0}' ? 'certificate_number')
    OR result #> '{items,0}' ?| ARRAY['client','snapshot','points','observations','technician'] THEN
    RAISE EXCEPTION 'The calibration API exposed unpublished records or private fields';
  END IF;
  result := public.read_integration_v1('cal_v1_' || repeat('B',43), 'ordens-servico');
  IF result->>'status' <> '200' OR jsonb_array_length(result->'items') <> 1
    OR result #>> '{items,0,title}' <> 'Inspection A'
    OR result #> '{items,0}' ?| ARRAY['requester_name','executor_name','description'] THEN
    RAISE EXCEPTION 'The work-order API did not isolate its resource data';
  END IF;

  result := public.read_integration_v1('cal_v1_' || repeat('A',43), 'ordens-servico');
  IF result->>'status' <> '403' OR result->>'request_id' IS NULL THEN
    RAISE EXCEPTION 'Credential permissions were not enforced';
  END IF;
  IF (public.read_integration_v1('cal_v1_' || repeat('D',43), 'instrumentos')->>'status') <> '401'
    OR (public.read_integration_v1('cal_v1_' || repeat('X',43), 'instrumentos')->>'status') <> '401'
    OR (public.read_integration_v1('cal_v1_' || repeat('A',43), 'instrumentos', NULL, 101)->>'status') <> '400' THEN
    RAISE EXCEPTION 'Expired credentials or invalid page parameters were accepted';
  END IF;

  FOR attempt IN 1..125 LOOP
    blocked := public.read_integration_v1('cal_v1_' || repeat('C',43), 'instrumentos', NULL, 1);
    EXIT WHEN blocked->>'status' = '429';
  END LOOP;
  IF blocked->>'status' <> '429' OR (blocked->>'retry_after')::integer NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'Quota did not produce a usable Retry-After';
  END IF;
  result := public.read_integration_v1('cal_v1_' || repeat('C',43), 'instrumentos', NULL, 1);
  IF result->>'status' = '429' AND result->>'request_id' <> blocked->>'request_id' THEN
    RAISE EXCEPTION 'Excessive requests created duplicate rate-limit log entries';
  END IF;
  BEGIN
    PERFORM id FROM public.integration_requests;
    RAISE EXCEPTION 'An anonymous caller queried the integration logs';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  unit_a uuid := (SELECT id FROM integration_fixture WHERE label = 'unit_a');
  key_id uuid := (SELECT id FROM integration_fixture WHERE label = 'primary_key');
BEGIN
  PERFORM set_config('request.jwt.claim.sub', (SELECT id::text FROM integration_fixture WHERE label = 'owner_b'), true);
  IF EXISTS (SELECT id FROM public.integration_requests) THEN
    RAISE EXCEPTION 'Another organization read integration request history';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', (SELECT id::text FROM integration_fixture WHERE label = 'owner_a'), true);
  IF NOT EXISTS (SELECT FROM public.integration_requests WHERE credential_id = key_id AND status = 403)
    OR NOT EXISTS (SELECT FROM public.integration_requests WHERE credential_id = key_id AND resource = 'calibracoes'
      AND status = 200 AND records_returned = 1) THEN
    RAISE EXCEPTION 'Request status and row count were not recorded';
  END IF;
  BEGIN
    PERFORM token_hash FROM public.integration_credentials WHERE id = key_id;
    RAISE EXCEPTION 'Credential digests were exposed through the directory';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM public.revoke_integration_credential(unit_a, key_id);
  IF (public.read_integration_v1('cal_v1_' || repeat('A',43), 'instrumentos')->>'status') <> '401'
    OR NOT EXISTS (SELECT FROM public.workspace_audit_events WHERE entity_id = key_id
      AND event_kind = 'integration_credential_changed' AND after_values->>'state' = 'revoked')
    OR EXISTS (SELECT FROM public.workspace_audit_events WHERE entity_id = key_id AND details ? 'token_hash') THEN
    RAISE EXCEPTION 'Revocation or secret-free credential auditing failed';
  END IF;
END;
$$;

ROLLBACK;
