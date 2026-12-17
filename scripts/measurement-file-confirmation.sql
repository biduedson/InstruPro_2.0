-- Run after migrations in a disposable database.
BEGIN;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  draft_id uuid := gen_random_uuid();
  batch_id uuid := gen_random_uuid();
  instrument uuid;
  saved public.calibration_execution_drafts;
  reply jsonb;
  first_point jsonb := '{"phase":"As Found","cycle":"Ascendente","reference":0,"point_index":1,"repetition":1,"indicated":null,"uncertainty":0.05,"signal":null}';
  occupied jsonb := '{"phase":"As Found","cycle":"Ascendente","reference":0,"point_index":1,"repetition":2,"indicated":4,"uncertainty":0.1,"signal":null}';
  first_reading jsonb := '{"position":0,"line":2,"target":{"phase":"As Found","cycle":"Ascendente","reference":0,"point_index":1,"repetition":1},"indicated":0,"captured_at":"2026-12-11T10:30:00-03:00"}';
  occupied_reading jsonb := '{"position":1,"line":3,"target":{"phase":"As Found","cycle":"Ascendente","reference":0,"point_index":1,"repetition":2},"indicated":5,"captured_at":"2026-12-11T10:30:01-03:00"}';
BEGIN
  PERFORM set_config('request.jwt.claim.sub', owner::text, true);
  INSERT INTO public.profiles (id, display_name, job_title)
  VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste')
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.instruments (tag, description, area, variable, unit, range_min, range_max, tolerance)
  VALUES ('MEAS-IMPORT', 'Sensor', 'Oficina', 'Pressão', 'bar', 0, 10, 1) RETURNING id INTO instrument;

  saved := public.save_calibration_execution_draft(draft_id, NULL,
    jsonb_build_object('instrument_id', instrument, 'points', jsonb_build_array(first_point, occupied)));

  BEGIN
    PERFORM public.confirm_measurement_import(draft_id, 1, batch_id, 'medicoes.xlsx', 'Coleta', 'bar',
      jsonb_build_array(first_reading, occupied_reading));
    RAISE EXCEPTION 'Occupied point was accepted.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'measurement_import_target_changed' THEN RAISE; END IF;
  END;
  IF EXISTS (SELECT FROM public.measurement_import_batches b WHERE b.draft_id = saved.id)
     OR (SELECT d.version FROM public.calibration_execution_drafts d WHERE d.id = saved.id) <> 1 THEN
    RAISE EXCEPTION 'Failure left a partial batch or incremented the draft version.';
  END IF;

  BEGIN
    PERFORM public.confirm_measurement_import(draft_id, 1, batch_id, 'medicoes.xlsx', 'Coleta', 'kPa',
      jsonb_build_array(first_reading));
    RAISE EXCEPTION 'Mismatched unit was accepted.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'measurement_import_unit' THEN RAISE; END IF;
  END;

  reply := public.confirm_measurement_import(draft_id, 1, batch_id, 'medicoes.xlsx', 'Coleta', 'bar', jsonb_build_array(first_reading));
  IF (reply->>'count')::int IS DISTINCT FROM 1 OR (reply#>>'{draft,version}')::int IS DISTINCT FROM 2
     OR reply#>'{draft,payload,points,0,indicated}' IS DISTINCT FROM '0'::jsonb
     OR reply#>'{draft,payload,points,0,uncertainty}' IS DISTINCT FROM '0.05'::jsonb
     OR reply#>'{draft,payload,points,1}' IS DISTINCT FROM occupied
     OR reply#>>'{draft,payload,points,0,indication_origin,batch_id}' IS DISTINCT FROM batch_id::text
     OR (reply#>>'{draft,payload,points,0,indication_origin,source_line}')::int IS DISTINCT FROM 2
     OR reply#>>'{draft,payload,points,0,indication_origin,captured_at}' IS DISTINCT FROM '2026-12-11T10:30:00-03:00'
     OR (SELECT sheet_name FROM public.measurement_import_batches b WHERE b.id = batch_id) IS DISTINCT FROM 'Coleta' THEN
    RAISE EXCEPTION 'Unexpected confirmation: %', reply;
  END IF;

  IF reply IS DISTINCT FROM public.confirm_measurement_import(draft_id, 1, batch_id, 'medicoes.xlsx', 'Coleta', 'bar', jsonb_build_array(first_reading)) THEN
    RAISE EXCEPTION 'A retry did not return the original result.';
  END IF;
  BEGIN
    PERFORM public.confirm_measurement_import(draft_id, 1, batch_id, 'medicoes.xlsx', 'Outro', 'bar', jsonb_build_array(first_reading));
    RAISE EXCEPTION 'A changed payload reused the batch identifier.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'measurement_import_batch_conflict' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.confirm_measurement_import(draft_id, 1, gen_random_uuid(), 'medicoes.xlsx', 'Coleta', 'bar', jsonb_build_array(first_reading));
    RAISE EXCEPTION 'A stale version was accepted.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'measurement_import_draft_changed' THEN RAISE; END IF;
  END;

  saved := public.save_calibration_execution_draft(draft_id, 2,
    (reply#>'{draft,payload}') || '{"observations":"Outro operador editou depois"}'::jsonb);
  reply := public.confirm_measurement_import(draft_id, 1, batch_id, 'medicoes.xlsx', 'Coleta', 'bar', jsonb_build_array(first_reading));
  IF reply->'draft' IS DISTINCT FROM 'null'::jsonb OR saved.version <> 3 THEN
    RAISE EXCEPTION 'Replay returned an old version after a subsequent save.';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', outsider::text, true);
  INSERT INTO public.profiles (id, display_name, job_title)
  VALUES (outsider, 'Conta externa de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;
  IF EXISTS (SELECT FROM public.measurement_import_batches b WHERE b.id = batch_id) THEN
    RAISE EXCEPTION 'The batch is readable by another account.';
  END IF;
  BEGIN
    PERFORM public.confirm_measurement_import(draft_id, 1, batch_id, 'medicoes.xlsx', 'Coleta', 'bar', jsonb_build_array(first_reading));
    RAISE EXCEPTION 'Another account confirmed the draft.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'measurement_import_unavailable' THEN RAISE; END IF;
  END;
END $$;

ROLLBACK;
