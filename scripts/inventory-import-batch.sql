-- Run in a disposable database after deploying the inventory import migration.
BEGIN;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  batch uuid := gen_random_uuid();
  results jsonb;
  payload jsonb;
  sample jsonb := jsonb_build_object(
    'tag', 'BATCH-01', 'description', 'Sensor', 'area', 'Oficina', 'variable', 'Pressão', 'unit', 'bar',
    'range_min', 0, 'range_max', 10, 'tolerance', 0.5, 'frequency_months', 12, 'last_calibration', '2026-12-01');
BEGIN
  PERFORM set_config('request.jwt.claim.sub', owner::text, true);

  INSERT INTO public.profiles (id, display_name, job_title)
  VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.instruments (tag, description, area, variable, unit, range_min, range_max, tolerance)
  VALUES ('TAKEN', 'Original', 'Oficina', 'Pressão', 'bar', 0, 10, 1);

  payload := jsonb_build_array(
    jsonb_build_object('line', 2, 'tag', 'BATCH-01', 'instrument', sample || jsonb_build_object('user_id', other)),
    jsonb_build_object('line', 3, 'tag', 'TAKEN', 'instrument', sample || '{"tag":"TAKEN"}'::jsonb),
    jsonb_build_object('line', 4, 'tag', 'BAD-RANGE', 'instrument', sample || '{"tag":"BAD-RANGE","range_min":10}'::jsonb),
    jsonb_build_object('line', 5, 'tag', 'SKIP', 'instrument', NULL),
    jsonb_build_object('line', 6, 'tag', 'BAD-DATE', 'instrument', sample || '{"tag":"BAD-DATE","last_calibration":"2026-02-30"}'::jsonb),
    jsonb_build_object('line', 7, 'tag', 'BATCH-02', 'instrument', sample || '{"tag":"BATCH-02"}'::jsonb));

  results := public.confirm_inventory_import(batch, payload);
  IF (SELECT array_agg(entry->>'status') FROM jsonb_array_elements(results) entry)
      IS DISTINCT FROM ARRAY['imported', 'duplicate', 'invalid', 'excluded', 'invalid', 'imported'] THEN
    RAISE EXCEPTION 'Unexpected row outcomes: %', results;
  END IF;

  IF (SELECT count(*) FROM public.instruments WHERE tag LIKE 'BATCH-%' AND user_id = owner
      AND last_calibration = '2026-12-01') <> 2 OR
     (SELECT description FROM public.instruments WHERE tag = 'TAKEN') <> 'Original' THEN
    RAISE EXCEPTION 'The batch used the supplied owner, lost data, or changed an existing instrument.';
  END IF;

  IF public.confirm_inventory_import(batch, payload) IS DISTINCT FROM results OR
     (SELECT receipt.results FROM public.inventory_import_batches receipt WHERE id = batch) IS DISTINCT FROM results THEN
    RAISE EXCEPTION 'The receipt was not returned consistently on retry.';
  END IF;

  BEGIN
    PERFORM public.confirm_inventory_import(batch, payload - 0);
    RAISE EXCEPTION 'A changed payload reused the same batch identifier.';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'inventory_import_batch_conflict' THEN RAISE; END IF;
  END;

  BEGIN
    UPDATE public.inventory_import_batches SET results = '[]' WHERE id = batch;
    RAISE EXCEPTION 'The caller could rewrite the receipt.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', other::text, true);

  INSERT INTO public.profiles (id, display_name, job_title)
  VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;
  IF EXISTS (SELECT 1 FROM public.inventory_import_batches WHERE id = batch) OR
     EXISTS (SELECT 1 FROM public.instruments WHERE tag = 'BATCH-01') THEN
    RAISE EXCEPTION 'Another account can read the import or instruments.';
  END IF;

  IF public.confirm_inventory_import(batch, jsonb_build_array(payload->0))->0->>'status' <> 'imported' THEN
    RAISE EXCEPTION 'The same tag and batch ID could not be used by a different owner.';
  END IF;
END $$;

SET LOCAL ROLE anon;
DO $$
BEGIN
  PERFORM public.confirm_inventory_import(gen_random_uuid(), '[]');
  RAISE EXCEPTION 'Anonymous caller executed inventory import.';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;

ROLLBACK;
