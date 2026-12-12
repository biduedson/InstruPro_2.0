CREATE TABLE public.calibration_execution_drafts (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  instrument_id uuid NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  calibration_id uuid UNIQUE,
  CONSTRAINT execution_drafts_instrument_owner_fkey
    FOREIGN KEY (instrument_id, user_id) REFERENCES public.instruments (id, user_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT execution_drafts_calibration_fkey
    FOREIGN KEY (calibration_id) REFERENCES public.calibrations (id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX execution_drafts_owner_updated ON public.calibration_execution_drafts (user_id, updated_at DESC);
CREATE INDEX execution_drafts_instrument_owner ON public.calibration_execution_drafts (instrument_id, user_id);
ALTER TABLE public.calibration_execution_drafts ENABLE ROW LEVEL SECURITY;
CREATE POLICY execution_drafts_read_own ON public.calibration_execution_drafts
  FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.calibration_execution_drafts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.calibration_execution_drafts TO authenticated;

CREATE FUNCTION public.save_calibration_execution_draft(target_draft uuid, expected_version integer, draft_payload jsonb)
RETURNS public.calibration_execution_drafts
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  target_instrument uuid := (draft_payload->>'instrument_id')::uuid;
  stored public.calibration_execution_drafts;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'execution_draft_auth_required'; END IF;
  IF target_draft IS NULL OR jsonb_typeof(draft_payload) IS DISTINCT FROM 'object'
    OR jsonb_typeof(draft_payload->'points') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'execution_draft_invalid';
  END IF;
  IF jsonb_array_length(draft_payload->'points') NOT BETWEEN 1 AND 100 OR pg_column_size(draft_payload) > 131072 THEN
    RAISE EXCEPTION 'execution_draft_invalid';
  END IF;
  IF NOT EXISTS (SELECT FROM public.instruments WHERE id = target_instrument AND user_id = actor) THEN
    RAISE EXCEPTION 'execution_draft_instrument_unavailable';
  END IF;

  IF expected_version IS NULL THEN
    INSERT INTO public.calibration_execution_drafts (id, user_id, instrument_id, payload)
    VALUES (target_draft, actor, target_instrument, draft_payload)
    ON CONFLICT (id) DO NOTHING
    RETURNING * INTO stored;
    IF FOUND THEN RETURN stored; END IF;
  END IF;

  SELECT * INTO stored
  FROM public.calibration_execution_drafts
  WHERE id = target_draft AND user_id = actor
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'execution_draft_unavailable'; END IF;

  -- A retransmitted write returns the result it already committed.
  IF stored.payload = draft_payload AND (
    stored.version = expected_version OR stored.version - 1 = coalesce(expected_version, 0)
  ) THEN
    RETURN stored;
  END IF;
  IF stored.calibration_id IS NOT NULL THEN RAISE EXCEPTION 'execution_draft_completed'; END IF;
  IF stored.version IS DISTINCT FROM expected_version THEN RAISE EXCEPTION 'execution_draft_conflict'; END IF;

  UPDATE public.calibration_execution_drafts
  SET payload = draft_payload, instrument_id = target_instrument,
      version = version + 1, updated_at = clock_timestamp()
  WHERE id = stored.id
  RETURNING * INTO stored;
  RETURN stored;
END;
$$;

CREATE FUNCTION public.finalize_calibration_execution(target_draft uuid, expected_version integer, draft_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  stored public.calibration_execution_drafts;
  input public.calibrations;
  calibration_key uuid;
BEGIN
  stored := public.save_calibration_execution_draft(target_draft, expected_version, draft_payload);
  IF stored.calibration_id IS NOT NULL THEN RETURN stored.calibration_id; END IF;

  input := jsonb_populate_record(NULL::public.calibrations, stored.payload);
  IF input.execution_date IS NULL OR nullif(btrim(input.company), '') IS NULL
    OR nullif(btrim(input.client), '') IS NULL OR nullif(btrim(input.technician), '') IS NULL
    OR (input.reference_certificate_id IS NULL AND
      (nullif(btrim(input.standard), '') IS NULL OR nullif(btrim(input.traceability), '') IS NULL))
    OR (input.procedure_revision_id IS NULL AND nullif(btrim(input.procedure), '') IS NULL)
    OR EXISTS (
      SELECT FROM jsonb_array_elements(input.points) AS readings(point)
      WHERE jsonb_typeof(point->'reference') IS DISTINCT FROM 'number'
        OR jsonb_typeof(point->'indicated') IS DISTINCT FROM 'number'
        OR jsonb_typeof(point->'uncertainty') IS DISTINCT FROM 'number'
        OR coalesce(point->>'phase', '') NOT IN ('As Found', 'As Left')
        OR coalesce(point->>'cycle', '') NOT IN ('Ascendente', 'Descendente')
        OR coalesce(jsonb_typeof(point->'signal'), '') NOT IN ('number', 'null')
        OR CASE WHEN point ? 'indication_origin' THEN
          jsonb_typeof(point->'indication_origin') IS DISTINCT FROM 'object'
          OR jsonb_typeof(point->'indication_origin'->'source') IS DISTINCT FROM 'string'
          OR char_length(btrim(point->'indication_origin'->>'source')) NOT BETWEEN 1 AND 160
          OR jsonb_typeof(point->'indication_origin'->'captured_at') IS DISTINCT FROM 'string'
          OR NOT isfinite((point->'indication_origin'->>'captured_at')::timestamptz)
        ELSE false END
    ) THEN
    RAISE EXCEPTION 'execution_draft_incomplete';
  END IF;

  INSERT INTO public.calibrations (
    user_id, instrument_id, certificate_number, execution_date, technician, company, client,
    reference_certificate_id, reference_exception_reason, standard, traceability,
    procedure_revision_id, procedure, ambient_temperature, humidity, observations, points
  ) VALUES (
    stored.user_id, stored.instrument_id,
    format('IP-%s-%s', to_char(input.execution_date, 'YYYY'), upper(left(gen_random_uuid()::text, 8))),
    input.execution_date, input.technician, input.company, input.client,
    input.reference_certificate_id, input.reference_exception_reason, coalesce(input.standard, ''), coalesce(input.traceability, ''),
    input.procedure_revision_id, coalesce(input.procedure, ''), coalesce(input.ambient_temperature, ''),
    coalesce(input.humidity, ''), coalesce(input.observations, ''), input.points
  ) RETURNING id INTO calibration_key;

  UPDATE public.calibration_execution_drafts SET calibration_id = calibration_key, updated_at = clock_timestamp()
  WHERE id = stored.id;
  RETURN calibration_key;
END;
$$;

REVOKE ALL ON FUNCTION public.save_calibration_execution_draft(uuid, integer, jsonb),
  public.finalize_calibration_execution(uuid, integer, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_calibration_execution_draft(uuid, integer, jsonb),
  public.finalize_calibration_execution(uuid, integer, jsonb) TO authenticated;
