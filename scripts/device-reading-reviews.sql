RESET ROLE;
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS device_owner \gset

CREATE FUNCTION pg_temp.simulator_capture(frame_id text, quality text DEFAULT 'valid', value numeric DEFAULT 125)
RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'id', frame_id, 'device', '{"id":"simulator-pressure"}'::jsonb, 'session_id', 'review-test-session',
    'adapter', '{"id":"simulator","version":"1.0.0"}'::jsonb, 'protocol', 'simulator-json', 'transport', 'internal',
    'quantity', 'Pressão', 'role', 'indication', 'quality', quality,
    'received_at', clock_timestamp(), 'device_at', clock_timestamp(),
    'original', jsonb_build_object('value', value, 'unit', 'kPa'),
    'normalized', '{"value":999,"unit":"bar"}'::jsonb
  );
$$;

DO $$
DECLARE
  actor uuid := auth.uid();
  instrument_id uuid;
  draft_id uuid := gen_random_uuid();
  other_draft uuid := gen_random_uuid();
  payload jsonb;
  readings jsonb;
  capture jsonb := pg_temp.simulator_capture('first-frame');
  staged jsonb;
  tested record;
  review_id uuid;
  first_id uuid;
  review public.device_reading_reviews;
  draft public.calibration_execution_drafts;
  final_payload jsonb;
  certificate public.calibrations;
  certificate_id uuid;
BEGIN
  INSERT INTO public.profiles (id, display_name, job_title)
  VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste')
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance, resolution)
  VALUES ('DEVICE-REVIEW', 'Review fixture', 'Lab', 'Pressão', 0, 5, 'bar', 1, 0.25)
  RETURNING id INTO instrument_id;
  SELECT jsonb_agg(jsonb_build_object('reference', point, 'indicated', NULL, 'uncertainty', 0.01,
      'phase', 'As Found', 'cycle', cycle, 'signal', NULL) ORDER BY point, cycle)
  INTO readings
  FROM (VALUES (0), (1.25), (2.5), (3.75), (5)) AS positions(point)
  CROSS JOIN (VALUES ('Ascendente'), ('Descendente')) AS cycles(cycle);
  payload := jsonb_build_object('instrument_id', instrument_id, 'points', readings);
  PERFORM public.save_calibration_execution_draft(draft_id, NULL, payload);
  PERFORM public.save_calibration_execution_draft(other_draft, NULL, payload);

  staged := public.stage_device_reading(draft_id, capture);
  first_id := (staged->'review'->>'id')::uuid;
  IF staged->'review'->>'status' IS DISTINCT FROM 'pending'
    OR staged->'review'->'reading'->'normalized'->'value' IS DISTINCT FROM '1.25'::jsonb
    OR staged->'review'->'suggested_point'->'reference' IS DISTINCT FROM '1.25'::jsonb
    OR (SELECT version FROM public.calibration_execution_drafts WHERE id = draft_id) <> 1 THEN
    RAISE EXCEPTION 'Staging did not independently normalize, suggest the closest point and preserve the draft: %', staged;
  END IF;

  staged := public.stage_device_reading(draft_id, jsonb_set(capture, '{normalized,value}', '72'));
  IF (staged->>'replayed')::boolean IS DISTINCT FROM true
    OR staged->'review'->>'id' IS DISTINCT FROM first_id::text
    OR staged->'review'->>'replay_count' IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'The duplicated transport frame did not resolve to the original review.';
  END IF;
  BEGIN
    PERFORM public.stage_device_reading(other_draft, capture);
    RAISE EXCEPTION 'A frame was linked to two drafts.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'device_review_already_linked' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  INSERT INTO public.profiles (id, display_name, job_title)
  VALUES (auth.uid(), 'Outra pessoa fictícia', 'Cargo de teste');
  IF EXISTS (SELECT FROM public.device_reading_reviews WHERE id = first_id) THEN
    RAISE EXCEPTION 'Another owner read a private review.';
  END IF;
  BEGIN
    PERFORM public.resolve_device_reading(first_id);
    RAISE EXCEPTION 'Another owner accepted a review.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'device_review_unavailable' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.stage_device_reading(draft_id, capture);
    RAISE EXCEPTION 'Another owner staged a private draft.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'device_review_draft_unavailable' THEN RAISE; END IF;
  END;
  PERFORM set_config('request.jwt.claim.sub', actor::text, true);

  FOR tested IN SELECT * FROM (VALUES
    (pg_temp.simulator_capture('unstable-frame', 'unstable'), 'unstable'),
    (pg_temp.simulator_capture('duplicate-flag', 'duplicate'), 'duplicate'),
    (pg_temp.simulator_capture('range-frame', 'valid', 600), 'out_of_range'),
    (pg_temp.simulator_capture('resolution-frame', 'valid', 130), 'resolution'),
    (jsonb_set(pg_temp.simulator_capture('wrong-role'), '{role}', '"reference"'), 'role'),
    (jsonb_set(pg_temp.simulator_capture('wrong-unit'), '{original,unit}', '"V"'), 'unit'),
    (jsonb_set(pg_temp.simulator_capture('late-frame'), '{device_at}', to_jsonb(clock_timestamp() - interval '25 seconds')), 'delayed'),
    (jsonb_set(pg_temp.simulator_capture('future-frame'), '{device_at}', to_jsonb(clock_timestamp() + interval '30 seconds')), 'timestamp'),
    (jsonb_set(capture, '{id}', '"frozen-frame"'), 'frozen')
  ) AS samples(frame, reason) LOOP
    staged := public.stage_device_reading(draft_id, tested.frame);
    IF staged->'review'->>'status' IS DISTINCT FROM 'blocked'
      OR staged->'review'->>'reason' IS DISTINCT FROM tested.reason THEN
      RAISE EXCEPTION 'Incorrect classification for %: %', tested.reason, staged;
    END IF;
  END LOOP;

  staged := public.stage_device_reading(draft_id, pg_temp.simulator_capture('pending-rejection'));
  review_id := (staged->'review'->>'id')::uuid;
  review := public.resolve_device_reading(review_id, 'Troca de conexão');
  IF review.status <> 'rejected' OR review.reason IS DISTINCT FROM 'Troca de conexão'
    OR (SELECT version FROM public.calibration_execution_drafts WHERE id = draft_id) <> 1 THEN
    RAISE EXCEPTION 'Rejection did not retain its reason or changed a draft.';
  END IF;

  staged := public.stage_device_reading(draft_id, pg_temp.simulator_capture('stale-version'));
  review_id := (staged->'review'->>'id')::uuid;

  review := public.resolve_device_reading(first_id);
  IF review.status <> 'confirmed' OR (public.resolve_device_reading(first_id)).status <> 'confirmed' THEN
    RAISE EXCEPTION 'Confirmation was not successful and idempotent.';
  END IF;
  SELECT * INTO STRICT draft FROM public.calibration_execution_drafts WHERE id = draft_id;
  IF draft.version <> 2 OR draft.payload->'points'->2->'indicated' IS DISTINCT FROM '1.25'::jsonb
    OR draft.payload->'points'->2->'uncertainty' IS DISTINCT FROM '0.01'::jsonb
    OR draft.payload->'points'->2->'indication_origin'->>'source' IS DISTINCT FROM 'Simulador · simulator-pressure'
    OR EXISTS (SELECT FROM public.calibrations WHERE user_id = actor) THEN
    RAISE EXCEPTION 'Confirmation altered unexpected evidence or created a certificate: %', draft.payload;
  END IF;
  review := public.resolve_device_reading(review_id);
  IF review.status <> 'blocked' OR review.reason IS DISTINCT FROM 'draft_changed' THEN
    RAISE EXCEPTION 'Another decision bypassed the draft version check.';
  END IF;
  SELECT jsonb_agg(
    CASE WHEN point->'indicated' = 'null'::jsonb THEN jsonb_set(point, '{indicated}', point->'reference') ELSE point END
    ORDER BY ordinal
  ) INTO readings
  FROM jsonb_array_elements(draft.payload->'points') WITH ORDINALITY AS points(point, ordinal);

  final_payload := draft.payload || jsonb_build_object(
    'execution_date', (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date,
    'technician', 'Operator', 'company', 'Lab', 'client', 'Homologação',
    'standard', 'Padrão de teste', 'traceability', 'Cadeia de teste', 'procedure', 'Comparação de pressão',
    'points', readings
  );
  certificate_id := public.finalize_calibration_execution(draft_id, draft.version, final_payload);
  SELECT * INTO STRICT certificate FROM public.calibrations WHERE id = certificate_id;
  IF certificate.result IS DISTINCT FROM 'Aprovado'
    OR abs(certificate.max_error - 0.2) > 0.000000000001
    OR certificate.points IS DISTINCT FROM readings
    OR certificate.points->2->'indication_origin'->>'source' IS DISTINCT FROM 'Simulador · simulator-pressure'
    OR (SELECT last_result FROM public.instruments WHERE id = instrument_id) IS DISTINCT FROM 'Aprovado'
    OR (SELECT calibration_id FROM public.calibration_execution_drafts WHERE id = draft_id) IS DISTINCT FROM certificate.id THEN
    RAISE EXCEPTION 'Finalization did not preserve the simulated indication and its guarded result: %', row_to_json(certificate);
  END IF;

  BEGIN
    PERFORM public.stage_device_reading(draft_id, pg_temp.simulator_capture('after-finalization'));
    RAISE EXCEPTION 'A completed draft accepted another reading.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'device_review_draft_unavailable' THEN RAISE; END IF;
  END;


  -- Serial captures use the selected position, current draft version and original measurement.
  capture := pg_temp.simulator_capture('serial-fieldlogger') || jsonb_build_object(
    'device', '{"id":"novus-fieldlogger-canal-3","model":"FieldLogger"}'::jsonb,
    'adapter', '{"id":"novus-fieldlogger","version":"1.0.0"}'::jsonb,
    'transport', 'web-serial', 'protocol', 'modbus-rtu', 'device_at', NULL,
    'original', '{"value":1.25,"unit":"bar"}'::jsonb
  );
  BEGIN
    PERFORM public.stage_device_reading(other_draft, capture);
    RAISE EXCEPTION 'A serial reading bypassed explicit point selection.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'device_review_invalid' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.stage_device_reading(other_draft, capture, 2, 9);
    RAISE EXCEPTION 'A serial reading used a stale draft version.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'device_review_stale' THEN RAISE; END IF;
  END;
  staged := public.stage_device_reading(other_draft, jsonb_set(
    jsonb_set(capture, '{id}', '"serial-wrong-unit"'), '{original,unit}', '"kPa"'), 2, 1);
  IF staged->'review'->>'reason' IS DISTINCT FROM 'unit' THEN
    RAISE EXCEPTION 'An incompatible serial unit passed: %', staged;
  END IF;

  staged := public.stage_device_reading(other_draft, capture, 2, 1);
  review_id := (staged->'review'->>'id')::uuid;
  IF staged->'review'->>'status' IS DISTINCT FROM 'pending'
    OR staged->'review'->'suggested_point'->'reference' IS DISTINCT FROM '0'::jsonb
    OR staged->'review'->'reading'->'normalized'->'value' IS DISTINCT FROM '1.25'::jsonb
    OR (SELECT version FROM public.calibration_execution_drafts WHERE id = other_draft) <> 1 THEN
    RAISE EXCEPTION 'Serial capture ignored point selection or trusted the client normalization: %', staged;
  END IF;
  review := public.resolve_device_reading(review_id);
  SELECT * INTO STRICT draft FROM public.calibration_execution_drafts WHERE id = other_draft;
  IF review.status <> 'confirmed' OR review.user_id <> actor OR review.decided_at IS NULL
    OR draft.version <> 2 OR draft.payload->'points'->1->'indicated' IS DISTINCT FROM '1.25'::jsonb
    OR draft.payload->'points'->2->'indicated' IS DISTINCT FROM 'null'::jsonb
    OR draft.payload->'points'->1->'indication_origin'->>'source' IS DISTINCT FROM 'Porta serial · novus-fieldlogger-canal-3'
    OR (public.stage_device_reading(other_draft, capture, 2, 1)->>'replayed') IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Serial confirmation failed to retain the point, origin, actor or replay protection.';
  END IF;
  staged := public.stage_device_reading(other_draft, jsonb_set(capture, '{id}', '"serial-filled-point"'), 2, 2);
  IF staged->'review'->>'reason' IS DISTINCT FROM 'no_point' THEN
    RAISE EXCEPTION 'A serial capture tried to overwrite a filled point.';
  END IF;

  IF has_table_privilege(current_user, 'public.device_reading_reviews', 'UPDATE') THEN
    RAISE EXCEPTION 'Direct review edits are possible.';
  END IF;
END $$;
ROLLBACK;
