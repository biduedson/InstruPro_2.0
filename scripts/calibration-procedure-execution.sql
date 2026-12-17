RESET ROLE;
SELECT gen_random_uuid() AS execution_owner, gen_random_uuid() AS execution_other \gset
INSERT INTO public.profiles (id, role, display_name, job_title) VALUES (:'execution_owner', 'admin', 'Perfil de teste', 'Cargo de teste');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'execution_owner', false),
       set_config('execution_test.other', :'execution_other', false),
       set_config('execution_test.owner', :'execution_owner', false) \gset

CREATE FUNCTION pg_temp.submit_procedure_test(
  target_instrument uuid, target_revision uuid, readings jsonb, target_standard uuid DEFAULT NULL
) RETURNS public.calibrations LANGUAGE sql AS $$
  INSERT INTO public.calibrations (
    instrument_id, certificate_number, execution_date, technician, standard, traceability,
    procedure, points, procedure_revision_id, procedure_snapshot, reference_certificate_id,
    ambient_temperature, humidity, result, max_error
  ) VALUES (
    target_instrument, gen_random_uuid()::text, (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date,
    'Operator', 'Manual standard', 'Manual traceability', 'Manual method', readings,
    target_revision, '{"forged":true}'::jsonb, target_standard, '22', '45', 'Reprovado', 999
  ) RETURNING *;
$$;

DO $$
DECLARE
  instrument_key uuid;
  wrong_instrument uuid;
  standard_key uuid;
  certificate_key uuid;
  procedure_key uuid := public.create_calibration_procedure('PROC-EXEC', 'Electrical calibration');
  revision public.calibration_procedure_revisions;
  next_id uuid;
  plan jsonb := '{"points":[0,12.5,100],"cycles":["Descendente"],"repetitions":2,"phases":["As Left"]}';
  payload jsonb := '{"title":"Electrical calibration","quantity":"Corrente elétrica","unit":"mA","range_min":-10,"range_max":100,
    "method":"Original method","acceptance_criteria":"Guarded tolerance","responsible":"Lab lead"}';
  readings jsonb;
  invalid jsonb;
  execution public.calibrations;
BEGIN
  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES ('EXEC-I', 'Current meter', 'Test', 'Corrente elétrica', -2, 6, 'mA', 1)
  RETURNING id INTO instrument_key;
  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES ('EXEC-WIDE', 'Wider current meter', 'Test', 'Corrente elétrica', -20, 100, 'mA', 1)
  RETURNING id INTO wrong_instrument;
  INSERT INTO public.reference_standards (code, description, quantity, unit, range_min, range_max)
  VALUES ('PAD-EXEC', 'Current source', 'Corrente elétrica', 'mA', -2, 6)
  RETURNING id INTO standard_key;
  INSERT INTO public.reference_standard_certificates (
    standard_id, issuer, certificate_number, revision, issued_on, valid_until, quantity, unit,
    range_min, range_max, uncertainty, scope, traceability
  ) VALUES (
    standard_key, 'Lab', 'EXEC-REF', 1, current_date - 10, current_date + 10,
    'Corrente elétrica', 'mA', -2, 6, 0.04, 'Current', 'Original chain'
  ) RETURNING id INTO certificate_key;

  SELECT * INTO STRICT revision FROM public.calibration_procedure_revisions WHERE procedure_id = procedure_key;
  PERFORM public.save_calibration_procedure_draft(revision.id, revision.updated_at,
    payload || jsonb_build_object('measurement_plan', plan));
  SELECT * INTO STRICT revision FROM public.calibration_procedure_revisions WHERE id = revision.id;

  SELECT jsonb_agg(jsonb_build_object('reference', reference, 'indicated', reference, 'uncertainty', 0.04,
      'phase', 'As Left', 'cycle', 'Descendente', 'point_index', point_index, 'repetition', repetition, 'signal', NULL)
      ORDER BY point_index, repetition)
  INTO readings
  FROM (VALUES (1, -2), (2, -1), (3, 6)) AS references_list(point_index, reference)
  CROSS JOIN generate_series(1, 2) AS repetitions(repetition);

  BEGIN
    PERFORM pg_temp.submit_procedure_test(instrument_key, revision.id, readings);
    RAISE EXCEPTION 'A draft was executed.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'procedure_revision_unavailable' THEN RAISE; END IF;
  END;
  PERFORM public.publish_calibration_procedure_revision(revision.id, revision.updated_at);

  BEGIN
    PERFORM pg_temp.submit_procedure_test(wrong_instrument, revision.id, readings);
    RAISE EXCEPTION 'A revision outside the instrument range was executed.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'procedure_revision_incompatible' THEN RAISE; END IF;
  END;

  FOR invalid IN SELECT unnest(ARRAY[
    readings - 1, readings || (readings->0), jsonb_set(readings, '{0}', readings->1),
    jsonb_set(readings, '{2,reference}', '0'), jsonb_set(readings, '{0,cycle}', '"Ascendente"'),
    jsonb_set(readings, '{0,phase}', '"As Found"'), jsonb_set(readings, '{0,point_index}', '4'),
    jsonb_set(readings, '{0,repetition}', '1.5'), jsonb_set(readings, '{0,repetition}', '"1"')
  ]) LOOP
    BEGIN
      PERFORM pg_temp.submit_procedure_test(instrument_key, revision.id, invalid);
      RAISE EXCEPTION 'An invalid execution grid was accepted: %', invalid;
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM <> 'procedure_measurement_grid_mismatch' THEN RAISE; END IF;
    END;
  END LOOP;
  IF (SELECT last_calibration FROM public.instruments WHERE id = instrument_key) IS NOT NULL THEN
    RAISE EXCEPTION 'A rejected grid updated the instrument.';
  END IF;

  SELECT * INTO STRICT execution FROM pg_temp.submit_procedure_test(instrument_key, revision.id, readings, certificate_key);
  IF execution.procedure_revision_id IS DISTINCT FROM revision.id
    OR execution.procedure IS DISTINCT FROM 'PROC-EXEC · rev. 1 · Electrical calibration'
    OR execution.procedure_snapshot->>'method' IS DISTINCT FROM 'Original method'
    OR execution.procedure_snapshot->'measurement_plan' IS DISTINCT FROM plan
    OR execution.reference_snapshot->>'certificate_number' IS DISTINCT FROM 'EXEC-REF'
    OR execution.ambient_temperature IS DISTINCT FROM '22' OR execution.humidity IS DISTINCT FROM '45'
    OR execution.points IS DISTINCT FROM readings
    OR execution.result IS DISTINCT FROM 'Aprovado' OR execution.max_error IS DISTINCT FROM 0.5::float THEN
    RAISE EXCEPTION 'The canonical execution did not preserve its evidence: %', row_to_json(execution);
  END IF;

  next_id := public.start_calibration_procedure_revision(procedure_key);
  PERFORM public.save_calibration_procedure_draft(next_id,
    (SELECT updated_at FROM public.calibration_procedure_revisions WHERE id = next_id),
    payload || '{"method":"New method"}'::jsonb);
  PERFORM public.publish_calibration_procedure_revision(next_id,
    (SELECT updated_at FROM public.calibration_procedure_revisions WHERE id = next_id));
  IF (SELECT procedure_snapshot FROM public.calibrations WHERE id = execution.id) IS DISTINCT FROM execution.procedure_snapshot THEN
    RAISE EXCEPTION 'Publishing revision two changed the executed revision.';
  END IF;

  UPDATE public.calibrations SET procedure_snapshot = execution.procedure_snapshot || '{"method":"Forged"}'
  WHERE id = execution.id;
  IF FOUND THEN RAISE EXCEPTION 'An owner updated historical execution evidence.'; END IF;

  PERFORM set_config('request.jwt.claim.sub', current_setting('execution_test.other'), true);
  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES ('EXEC-OTHER', 'Other current meter', 'Test', 'Corrente elétrica', -2, 6, 'mA', 1)
  RETURNING id INTO wrong_instrument;
  BEGIN
    PERFORM pg_temp.submit_procedure_test(wrong_instrument, revision.id, readings);
    RAISE EXCEPTION 'Another owner executed a private revision.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'procedure_revision_unavailable' THEN RAISE; END IF;
  END;
  IF EXISTS (SELECT FROM public.calibrations WHERE id = execution.id) THEN
    RAISE EXCEPTION 'Another owner read the execution.';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', current_setting('execution_test.owner'), true);

  SELECT jsonb_agg(jsonb_build_object('reference', reference, 'indicated', reference, 'uncertainty', 0,
      'phase', 'As Found', 'cycle', cycle, 'signal', NULL))
  INTO readings
  FROM generate_series(-2, 6, 2) AS refs(reference)
  CROSS JOIN (VALUES ('Ascendente'), ('Descendente')) AS cycles(cycle);
  SELECT * INTO STRICT execution FROM pg_temp.submit_procedure_test(instrument_key, NULL, readings);
  IF execution.procedure_snapshot IS NOT NULL OR execution.procedure IS DISTINCT FROM 'Manual method'
    OR execution.result IS DISTINCT FROM 'Aprovado' THEN
    RAISE EXCEPTION 'A manual calibration no longer follows the baseline.';
  END IF;
END $$;
RESET ROLE;
