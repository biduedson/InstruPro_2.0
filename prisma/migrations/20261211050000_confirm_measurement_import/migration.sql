CREATE TABLE public.measurement_import_batches (
  draft_id uuid NOT NULL REFERENCES public.calibration_execution_drafts(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  user_id uuid NOT NULL,
  payload_hash bytea NOT NULL,
  file_name text NOT NULL,
  sheet_name text,
  applied_version integer NOT NULL,
  rows jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (draft_id, id)
);

ALTER TABLE public.measurement_import_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY measurement_import_batches_read_own ON public.measurement_import_batches
  FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.measurement_import_batches FROM PUBLIC, anon, authenticated;
GRANT SELECT (draft_id, id, file_name, sheet_name, applied_version, rows, created_at)
  ON public.measurement_import_batches TO authenticated;

CREATE FUNCTION public.confirm_measurement_import(target_draft uuid, expected_version integer, batch_id uuid,
  source_file text, source_sheet text, source_unit text, readings jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  draft public.calibration_execution_drafts;
  batch public.measurement_import_batches;
  instrument_unit text;
  fingerprint bytea;
  entry jsonb;
  point jsonb;
  position integer;
  placed integer[] := ARRAY[]::integer[];
  source_lines integer[] := ARRAY[]::integer[];
  row_line integer;
  capture text;
  next_payload jsonb;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'measurement_import_auth'; END IF;
  IF target_draft IS NULL OR batch_id IS NULL OR expected_version IS NULL OR expected_version < 1
     OR source_file IS NULL OR char_length(btrim(source_file)) NOT BETWEEN 1 AND 255
     OR source_file !~* '\.(csv|xlsx)$'
     OR (source_sheet IS NOT NULL AND char_length(btrim(source_sheet)) NOT BETWEEN 1 AND 80)
     OR source_unit IS NULL OR char_length(btrim(source_unit)) NOT BETWEEN 1 AND 32
     OR jsonb_typeof(readings) IS DISTINCT FROM 'array' OR pg_column_size(readings) > 131072 THEN
    RAISE EXCEPTION 'measurement_import_invalid';
  END IF;
  IF jsonb_array_length(readings) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'measurement_import_invalid'; END IF;

  SELECT * INTO draft FROM public.calibration_execution_drafts d
    WHERE d.id = target_draft AND d.user_id = actor FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'measurement_import_unavailable'; END IF;

  fingerprint := sha256(convert_to(jsonb_build_array(expected_version, source_file, source_sheet, source_unit, readings)::text, 'UTF8'));
  SELECT * INTO batch FROM public.measurement_import_batches b
    WHERE b.draft_id = draft.id AND b.id = batch_id AND b.user_id = actor;
  IF FOUND THEN
    IF batch.payload_hash <> fingerprint THEN RAISE EXCEPTION 'measurement_import_batch_conflict'; END IF;
  ELSE
    IF draft.calibration_id IS NOT NULL THEN RAISE EXCEPTION 'measurement_import_completed'; END IF;
    IF draft.version <> expected_version THEN RAISE EXCEPTION 'measurement_import_draft_changed'; END IF;
    SELECT i.unit INTO instrument_unit FROM public.instruments i
      WHERE i.id = draft.instrument_id AND i.user_id = actor FOR SHARE;
    IF NOT FOUND OR btrim(instrument_unit) IS DISTINCT FROM source_unit THEN RAISE EXCEPTION 'measurement_import_unit'; END IF;

    next_payload := draft.payload;
    FOR entry IN SELECT value FROM jsonb_array_elements(readings) LOOP
      IF jsonb_typeof(entry) IS DISTINCT FROM 'object'
         OR jsonb_typeof(entry->'position') IS DISTINCT FROM 'number' OR entry->>'position' !~ '^[0-9]{1,2}$'
         OR jsonb_typeof(entry->'line') IS DISTINCT FROM 'number' OR entry->>'line' !~ '^[0-9]{1,7}$'
         OR jsonb_typeof(entry->'indicated') IS DISTINCT FROM 'number'
         OR jsonb_typeof(entry->'captured_at') IS DISTINCT FROM 'string'
         OR jsonb_typeof(entry->'target') IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'measurement_import_invalid';
      END IF;
      position := (entry->>'position')::integer;
      row_line := (entry->>'line')::integer;
      capture := entry->>'captured_at';
      IF row_line < 2 OR row_line = ANY(source_lines) OR position = ANY(placed)
         OR capture !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$'
         OR NOT isfinite(capture::timestamptz)
         OR NOT (abs((entry->>'indicated')::double precision) < 'Infinity'::double precision) THEN
        RAISE EXCEPTION 'measurement_import_invalid';
      END IF;

      point := next_payload->'points'->position;
      IF point IS NULL OR jsonb_typeof(point->'indicated') IS DISTINCT FROM 'null'
         OR (entry->'target') IS DISTINCT FROM jsonb_strip_nulls(jsonb_build_object(
           'phase', point->'phase', 'cycle', point->'cycle', 'reference', point->'reference',
           'point_index', point->'point_index', 'repetition', point->'repetition')) THEN
        RAISE EXCEPTION 'measurement_import_target_changed';
      END IF;

      next_payload := jsonb_set(next_payload, ARRAY['points', position::text],
        point || jsonb_build_object('indicated', entry->'indicated', 'indication_origin', jsonb_build_object(
          'source', 'Planilha · ' || left(source_file, 72), 'captured_at', capture,
          'batch_id', batch_id, 'source_line', row_line)));
      placed := array_append(placed, position);
      source_lines := array_append(source_lines, row_line);
    END LOOP;
    IF pg_column_size(next_payload) > 131072 THEN RAISE EXCEPTION 'measurement_import_invalid'; END IF;

    UPDATE public.calibration_execution_drafts d
      SET payload = next_payload, version = d.version + 1, updated_at = clock_timestamp()
      WHERE d.id = draft.id RETURNING * INTO draft;
    INSERT INTO public.measurement_import_batches (draft_id, id, user_id, payload_hash, file_name, sheet_name, applied_version, rows)
      VALUES (draft.id, batch_id, actor, fingerprint, source_file, source_sheet, draft.version, readings)
      RETURNING * INTO batch;
  END IF;

  RETURN jsonb_build_object('count', jsonb_array_length(batch.rows), 'draft',
    CASE WHEN draft.version = batch.applied_version AND draft.calibration_id IS NULL THEN to_jsonb(draft) ELSE NULL END);
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_measurement_import(uuid, integer, uuid, text, text, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_measurement_import(uuid, integer, uuid, text, text, text, jsonb)
  TO authenticated;
