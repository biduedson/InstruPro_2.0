RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS draft_owner \gset
INSERT INTO public.profiles (id, display_name, job_title)
VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE
  actor uuid := auth.uid();
  instrument_key uuid;
  draft_key uuid := gen_random_uuid();
  direct_key uuid := gen_random_uuid();
  stored public.calibration_execution_drafts;
  partial jsonb;
  full_payload jsonb;
  readings jsonb;
  failed_grid jsonb;
  completed_id uuid;
  direct_id uuid;
BEGIN
  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES ('DRAFT-01', 'Draft test', 'Test', 'Temperatura', 0, 100, '°C', 1)
  RETURNING id INTO instrument_key;

  SELECT jsonb_agg(jsonb_build_object('reference', point, 'indicated', point, 'uncertainty', CASE WHEN point = 100 THEN 0.5 ELSE 0 END,
    'phase', 'As Found', 'cycle', cycle, 'signal', NULL) ORDER BY point, cycle) INTO readings
  FROM (VALUES (0), (25), (50), (75), (100)) AS positions(point)
  CROSS JOIN (VALUES ('Ascendente'), ('Descendente')) AS cycles(cycle);

  readings := jsonb_set(readings, '{0,indication_origin}', '{"source":"Meter A","captured_at":"2026-01-01T10:00:00-03:00"}');
  full_payload := jsonb_build_object('instrument_id', instrument_key, 'execution_date',
    (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date, 'technician', 'Operator', 'company', 'Lab',
    'client', 'Customer', 'standard', 'Standard', 'traceability', 'Chain', 'procedure', 'Direct comparison', 'points', readings);
  partial := jsonb_set(jsonb_set(full_payload, '{points,0,indicated}', 'null'), '{client}', '""');

  stored := public.save_calibration_execution_draft(draft_key, NULL, partial);
  IF stored.version <> 1 OR stored.payload IS DISTINCT FROM partial
    OR EXISTS (SELECT FROM public.calibrations WHERE instrument_id = instrument_key)
    OR (SELECT last_calibration FROM public.instruments WHERE id = instrument_key) IS NOT NULL THEN
    RAISE EXCEPTION 'Draft did not persist independently of calibration and instrument state.';
  END IF;
  IF (public.save_calibration_execution_draft(draft_key, NULL, partial)).version <> 1 THEN
    RAISE EXCEPTION 'Create retry changed the version.';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  IF EXISTS (SELECT FROM public.calibration_execution_drafts WHERE id = draft_key) THEN
    RAISE EXCEPTION 'Another owner read a private draft.';
  END IF;
  BEGIN
    PERFORM public.finalize_calibration_execution(draft_key, 1, full_payload);
    RAISE EXCEPTION 'Another owner could complete a private execution.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'execution_draft_instrument_unavailable' THEN RAISE; END IF;
  END;
  PERFORM set_config('request.jwt.claim.sub', actor::text, true);

  partial := jsonb_set(partial, '{technician}', '"Second edit"');
  stored := public.save_calibration_execution_draft(draft_key, 1, partial);
  IF stored.version <> 2 OR (public.save_calibration_execution_draft(draft_key, 1, partial)).version <> 2 THEN
    RAISE EXCEPTION 'Save and retry did not use the same revision.';
  END IF;
  BEGIN
    PERFORM public.save_calibration_execution_draft(draft_key, 1, full_payload);
    RAISE EXCEPTION 'A stale client overwrote the draft.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'execution_draft_conflict' THEN RAISE; END IF;
  END;

  BEGIN
    PERFORM public.finalize_calibration_execution(draft_key, 2, partial);
    RAISE EXCEPTION 'An incomplete draft was finalized.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'execution_draft_incomplete' THEN RAISE; END IF;
  END;
  failed_grid := jsonb_set(full_payload, '{points,0,reference}', '1');
  BEGIN
    PERFORM public.finalize_calibration_execution(draft_key, 2, failed_grid);
    RAISE EXCEPTION 'The database did not reject invalid final measurements.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Pontos padrão%' THEN RAISE; END IF;
  END;
  SELECT * INTO STRICT stored FROM public.calibration_execution_drafts WHERE id = draft_key;
  IF stored.version <> 2 OR stored.payload IS DISTINCT FROM partial OR stored.calibration_id IS NOT NULL THEN
    RAISE EXCEPTION 'Failed finalization altered the draft.';
  END IF;

  completed_id := public.finalize_calibration_execution(draft_key, 2, full_payload);
  IF completed_id IS NULL OR completed_id IS DISTINCT FROM public.finalize_calibration_execution(draft_key, 2, full_payload)
    OR (SELECT count(*) FROM public.calibrations WHERE instrument_id = instrument_key) <> 1
    OR (SELECT result FROM public.calibrations WHERE id = completed_id) IS DISTINCT FROM 'Aprovado'
    OR (SELECT points->0->'indication_origin'->>'source' FROM public.calibrations WHERE id = completed_id) IS DISTINCT FROM 'Meter A'
    OR (SELECT calibration_id FROM public.calibration_execution_drafts WHERE id = draft_key) IS DISTINCT FROM completed_id THEN
    RAISE EXCEPTION 'Finalization or its retry did not produce exactly one valid historical record.';
  END IF;
  BEGIN
    PERFORM public.save_calibration_execution_draft(draft_key, 3, partial);
    RAISE EXCEPTION 'A finalized execution was edited.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'execution_draft_completed' THEN RAISE; END IF;
  END;
  IF has_table_privilege(current_user, 'public.calibration_execution_drafts', 'UPDATE') THEN
    RAISE EXCEPTION 'The application role could directly change the execution.';
  END IF;

  direct_id := public.finalize_calibration_execution(direct_key, NULL, full_payload);
  IF direct_id IS NULL OR direct_id IS DISTINCT FROM public.finalize_calibration_execution(direct_key, NULL, full_payload)
    OR (SELECT count(*) FROM public.calibrations WHERE instrument_id = instrument_key) <> 2 THEN
    RAISE EXCEPTION 'Direct finalization without a previously saved draft is not idempotent.';
  END IF;
END $$;
RESET ROLE;
