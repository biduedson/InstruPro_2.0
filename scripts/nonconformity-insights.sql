BEGIN;

CREATE TEMP TABLE insight_accounts (kind text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), role text NOT NULL);
INSERT INTO insight_accounts (kind, role) VALUES ('manager','admin'), ('reader','user'), ('outsider','user');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, role, kind, 'Cargo de teste' FROM insight_accounts;
GRANT SELECT ON insight_accounts TO authenticated;

CREATE FUNCTION pg_temp.record_insight_calibration(
  unit_key uuid, instrument_key uuid, execution_day date, delta numeric, adjustment numeric DEFAULT NULL,
  method text DEFAULT 'Fixture method'
) RETURNS uuid LANGUAGE sql AS $$
  SELECT public.finalize_calibration_execution(gen_random_uuid(), NULL, jsonb_build_object(
    'instrument_id', instrument_key, 'workspace_unit_id', unit_key, 'execution_date', execution_day,
    'technician', 'Fixture operator', 'company', 'Fixture', 'client', 'Fixture',
    'standard', 'Manual standard', 'traceability', 'Manual chain', 'procedure', method,
    'points', jsonb_agg(jsonb_build_object('reference', point, 'indicated', point + error_value, 'uncertainty', 0.1,
      'phase', phase, 'cycle', cycle, 'signal', NULL))
  )) FROM (VALUES (0),(25),(50),(75),(100)) AS samples(point)
    CROSS JOIN (VALUES ('Ascendente'),('Descendente')) AS cycles(cycle)
    CROSS JOIN (VALUES ('As Found', delta), ('As Left', adjustment)) AS phases(phase, error_value)
    WHERE error_value IS NOT NULL;
$$;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  manager_id uuid := (SELECT id FROM insight_accounts WHERE kind = 'manager');
  reader_id uuid := (SELECT id FROM insight_accounts WHERE kind = 'reader');
  outsider_id uuid := (SELECT id FROM insight_accounts WHERE kind = 'outsider');
  unit_key uuid;
  other_unit uuid;
  instrument_key uuid;
  other_instrument uuid;
  prior_key uuid;
  first_failure uuid;
  second_failure uuid;
  execution_day date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  report jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  unit_key := public.create_workspace_organization('Insights fixture', 'Quality unit');
  other_unit := public.create_workspace_organization('Unrelated fixture', 'Unrelated unit');
  PERFORM public.invite_workspace_unit_member(unit_key, reader_id, 'viewer');
  PERFORM public.set_unit_nonconformity_policy(unit_key, true);

  INSERT INTO public.instruments (workspace_unit_id, tag, description, model, manufacturer, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_key, 'INS-01', 'Fixture', 'Original model', 'Acme', 'Line A', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO instrument_key;
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (other_unit, 'INS-02', 'Fixture', 'Line B', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO other_instrument;

  prior_key := pg_temp.record_insight_calibration(unit_key, instrument_key, execution_day - 6, 0.5, 0.25);
  first_failure := pg_temp.record_insight_calibration(unit_key, instrument_key, execution_day - 5, 3);
  UPDATE public.instruments SET model = 'Replacement model', manufacturer = 'ACME', area = 'Line B' WHERE id = instrument_key;
  second_failure := pg_temp.record_insight_calibration(unit_key, instrument_key, execution_day - 4, 4);
  PERFORM pg_temp.record_insight_calibration(unit_key, instrument_key, execution_day - 2, 0, NULL, 'Different method');
  PERFORM pg_temp.record_insight_calibration(other_unit, other_instrument, execution_day - 1, 4);

  PERFORM public.set_unit_calibration_review(unit_key, true);
  PERFORM pg_temp.record_insight_calibration(unit_key, instrument_key, execution_day, 5);

  PERFORM set_config('request.jwt.claim.sub', reader_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  BEGIN
    PERFORM public.get_nonconformity_insights(unit_key, execution_day - 5, execution_day);
    RAISE EXCEPTION 'Unit reader accessed the nonconformity report directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  PERFORM public.change_workspace_unit_member_role(unit_key, reader_id, 'auditor');
  PERFORM set_config('request.jwt.claim.sub', reader_id::text, true);
  report := public.get_nonconformity_insights(unit_key, execution_day - 5, execution_day);
  IF NOT report @> '{"released":3,"failed":2,"drift_total":2}'::jsonb
    OR NOT report->'breakdown' @> '[
      {"kind":"model","label":"Original model","total":1,"failed":1},
      {"kind":"model","label":"Replacement model","total":2,"failed":1},
      {"kind":"manufacturer","total":3,"failed":2},
      {"kind":"area","label":"Line A","total":1,"failed":1},
      {"kind":"area","label":"Line B","total":2,"failed":1}
    ]'::jsonb THEN
    RAISE EXCEPTION 'Wrong released results or snapshot groups: %', report;
  END IF;
  IF NOT report->'recurrences' @> jsonb_build_array(jsonb_build_object(
      'instrument_id', instrument_key, 'total', 2, 'last_failure', execution_day - 4
    )) OR jsonb_array_length(report->'recurrences') <> 1 THEN
    RAISE EXCEPTION 'Recurrence count did not match linked cases: %', report;
  END IF;
  IF NOT report->'drift' @> jsonb_build_array(
    jsonb_build_object('calibration_id', first_failure, 'previous_calibration_id', prior_key,
      'previous_error', 0.25, 'current_error', 3, 'delta', 2.75, 'comparable_points', 10),
    jsonb_build_object('calibration_id', second_failure, 'previous_calibration_id', first_failure,
      'previous_error', 3, 'current_error', 4, 'delta', 1, 'comparable_points', 10)
  ) THEN
    RAISE EXCEPTION 'Drift ignored phase, a prior calibration, or method compatibility: %', report;
  END IF;

  report := public.get_nonconformity_insights(unit_key, execution_day - 5, execution_day - 5, instrument_key);
  IF NOT report @> '{"released":1,"failed":1,"drift_total":1,"recurrences":[]}'::jsonb THEN
    RAISE EXCEPTION 'Inclusive period and instrument filter are incorrect: %', report;
  END IF;
  report := public.get_nonconformity_insights(unit_key, execution_day - 5, execution_day, other_instrument);
  IF NOT report @> '{"released":0,"failed":0,"drift_total":0,"breakdown":[],"recurrences":[]}'::jsonb THEN
    RAISE EXCEPTION 'A foreign instrument affected the report: %', report;
  END IF;
  BEGIN
    PERFORM public.get_nonconformity_insights(unit_key, execution_day, execution_day - 1);
    RAISE EXCEPTION 'Inverted date range was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', outsider_id::text, true);
  BEGIN
    PERFORM public.get_nonconformity_insights(unit_key, execution_day - 5, execution_day);
    RAISE EXCEPTION 'Outsider queried another unit';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

ROLLBACK;
