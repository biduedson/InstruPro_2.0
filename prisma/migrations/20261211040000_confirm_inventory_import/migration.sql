CREATE TABLE public.inventory_import_batches (
  user_id uuid NOT NULL,
  id uuid NOT NULL,
  payload_hash bytea NOT NULL,
  results jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);

ALTER TABLE public.inventory_import_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY inventory_import_batches_read_own ON public.inventory_import_batches
  FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.inventory_import_batches FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, results, created_at) ON public.inventory_import_batches TO authenticated;

CREATE FUNCTION public.confirm_inventory_import(batch_id uuid, batch_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  signature bytea;
  stored public.inventory_import_batches;
  entry jsonb;
  instrument public.instruments;
  line_number integer;
  row_tag text;
  row_status text;
  inserted_id uuid;
  outcomes jsonb := '[]'::jsonb;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'inventory_import_auth_required'; END IF;
  IF batch_id IS NULL OR jsonb_typeof(batch_rows) IS DISTINCT FROM 'array'
     OR pg_column_size(batch_rows) > 4194304 THEN
    RAISE EXCEPTION 'inventory_import_invalid';
  END IF;
  IF jsonb_array_length(batch_rows) NOT BETWEEN 1 AND 500 OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(batch_rows) AS row(value)
    WHERE jsonb_typeof(value) IS DISTINCT FROM 'object'
       OR jsonb_typeof(value->'line') IS DISTINCT FROM 'number'
       OR value->>'line' !~ '^[1-9][0-9]{0,9}$'
       OR (value->>'line')::numeric NOT BETWEEN 2 AND 2147483647
       OR jsonb_typeof(value->'tag') IS DISTINCT FROM 'string'
       OR coalesce(jsonb_typeof(value->'instrument'), '') NOT IN ('object', 'null')
  ) OR (SELECT count(DISTINCT value->>'line') FROM jsonb_array_elements(batch_rows))
      <> jsonb_array_length(batch_rows) THEN
    RAISE EXCEPTION 'inventory_import_invalid';
  END IF;

  signature := sha256(convert_to(batch_rows::text, 'UTF8'));
  INSERT INTO public.inventory_import_batches (user_id, id, payload_hash)
  VALUES (actor, batch_id, signature)
  ON CONFLICT (user_id, id) DO NOTHING;

  IF NOT FOUND THEN
    SELECT * INTO stored FROM public.inventory_import_batches b WHERE b.user_id = actor AND b.id = batch_id;
    IF stored.payload_hash IS DISTINCT FROM signature THEN
      RAISE EXCEPTION 'inventory_import_batch_conflict';
    END IF;
    RETURN stored.results;
  END IF;

  FOR entry IN SELECT value FROM jsonb_array_elements(batch_rows) LOOP
    line_number := (entry->>'line')::integer;
    row_tag := entry->>'tag';
    inserted_id := NULL;
    row_status := CASE WHEN entry->>'reason' = 'invalid' THEN 'invalid' ELSE 'excluded' END;
    IF jsonb_typeof(entry->'instrument') = 'object' THEN
      BEGIN
        instrument := jsonb_populate_record(NULL::public.instruments, entry->'instrument');
        IF instrument.tag IS DISTINCT FROM row_tag OR nullif(btrim(instrument.tag), '') IS NULL
           OR nullif(btrim(instrument.description), '') IS NULL
           OR nullif(btrim(instrument.area), '') IS NULL OR nullif(btrim(instrument.unit), '') IS NULL
           OR NOT (instrument.range_min > '-Infinity'::double precision AND instrument.range_max < 'Infinity'::double precision
                   AND instrument.tolerance < 'Infinity'::double precision)
           OR (instrument.last_calibration IS NOT NULL AND NOT isfinite(instrument.last_calibration))
           OR (instrument.next_calibration IS NOT NULL AND NOT isfinite(instrument.next_calibration)) THEN
          RAISE check_violation;
        END IF;
        INSERT INTO public.instruments (
          user_id, tag, description, area, variable, unit, range_min, range_max, tolerance, frequency_months,
          manufacturer, model, serial_number, location, output_signal, technician, kks, plant, resolution,
          criticality, responsible, operational_status, last_calibration, next_calibration
        ) VALUES (
          actor, instrument.tag, instrument.description, instrument.area, instrument.variable, instrument.unit,
          instrument.range_min, instrument.range_max, instrument.tolerance, instrument.frequency_months,
          coalesce(instrument.manufacturer, ''), coalesce(instrument.model, ''), coalesce(instrument.serial_number, ''),
          coalesce(instrument.location, ''), coalesce(instrument.output_signal, '4–20 mA'), coalesce(instrument.technician, ''),
          instrument.kks, instrument.plant, instrument.resolution, instrument.criticality, instrument.responsible,
          instrument.operational_status, instrument.last_calibration, instrument.next_calibration
        )
        ON CONFLICT ON CONSTRAINT instruments_user_id_tag_key DO NOTHING RETURNING id INTO inserted_id;
        row_status := CASE WHEN inserted_id IS NULL THEN 'duplicate' ELSE 'imported' END;
      EXCEPTION WHEN check_violation OR not_null_violation OR data_exception THEN
        row_status := 'invalid';
      END;
    END IF;

    outcomes := outcomes || jsonb_build_array(
      jsonb_build_object('line', line_number, 'tag', row_tag, 'status', row_status, 'instrument_id', inserted_id)
    );
  END LOOP;

  UPDATE public.inventory_import_batches b SET results = outcomes
  WHERE b.user_id = actor AND b.id = batch_id;
  RETURN outcomes;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_inventory_import(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_inventory_import(uuid, jsonb) TO authenticated;
