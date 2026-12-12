CREATE TABLE public.device_reading_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  execution_id uuid NOT NULL,
  draft_version integer NOT NULL,
  device_id text NOT NULL,
  session_id text NOT NULL,
  reading_id text NOT NULL,
  device_at timestamptz,
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  reading jsonb NOT NULL,
  replay_count integer NOT NULL DEFAULT 0 CHECK (replay_count >= 0),
  point_position integer,
  suggested_point jsonb,
  status text NOT NULL CHECK (status IN ('pending', 'blocked', 'confirmed', 'rejected')),
  reason text,
  decided_at timestamptz,
  CONSTRAINT device_reading_reviews_capture_key UNIQUE (user_id, device_id, session_id, reading_id)
);

CREATE INDEX device_reading_reviews_owner_recent ON public.device_reading_reviews (user_id, received_at DESC);
CREATE INDEX device_reading_reviews_source_clock ON public.device_reading_reviews (user_id, device_id, session_id, device_at);
ALTER TABLE public.device_reading_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY device_reading_reviews_own ON public.device_reading_reviews FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.device_reading_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.device_reading_reviews TO authenticated;

-- The public RPC verifies the current simulator protocol independently of the browser.
CREATE FUNCTION public.normalize_simulator_indication(capture jsonb, target_unit text)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
DECLARE
  value numeric;
  source_unit text := capture->'original'->>'unit';
BEGIN
  IF jsonb_typeof(capture->'original'->'value') IS DISTINCT FROM 'number' THEN RETURN NULL; END IF;
  value := (capture->'original'->>'value')::numeric;
  IF capture->>'quantity' = 'Pressão' AND source_unit = 'kPa' THEN
    RETURN CASE target_unit
      WHEN 'Pa' THEN value * 1000 WHEN 'kPa' THEN value WHEN 'MPa' THEN value / 1000
      WHEN 'bar' THEN value / 100 WHEN 'mbar' THEN value * 10 WHEN 'psi' THEN value * 1000 / 6894.757
    END;
  ELSIF capture->>'quantity' = 'Temperatura' AND source_unit = '°F' THEN
    RETURN CASE target_unit
      WHEN '°F' THEN value WHEN '°C' THEN (value - 32) / 1.8 WHEN 'K' THEN (value - 32) / 1.8 + 273.15
    END;
  ELSIF capture->>'quantity' = 'Corrente elétrica' AND source_unit IN ('µA', 'μA') THEN
    RETURN CASE target_unit
      WHEN 'A' THEN value / 1000000 WHEN 'mA' THEN value / 1000 WHEN 'µA' THEN value WHEN 'μA' THEN value
    END;
  END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION public.device_indication_issue(capture jsonb, instrument public.instruments)
RETURNS text LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  value numeric;
  steps numeric;
BEGIN
  IF capture->>'role' IS DISTINCT FROM 'indication' THEN RETURN 'role'; END IF;
  IF coalesce(capture->>'quality', 'invalid') <> 'valid' THEN RETURN coalesce(capture->>'quality', 'invalid'); END IF;
  IF capture->>'quantity' IS DISTINCT FROM instrument.variable
    OR capture->'normalized'->>'unit' IS DISTINCT FROM btrim(instrument.unit) THEN RETURN 'unit'; END IF;
  IF jsonb_typeof(capture->'normalized'->'value') IS DISTINCT FROM 'number'
    OR jsonb_typeof(capture->'original'->'value') IS DISTINCT FROM 'number' THEN RETURN 'invalid'; END IF;
  value := (capture->'normalized'->>'value')::numeric;
  IF value < instrument.range_min::numeric OR value > instrument.range_max::numeric THEN RETURN 'out_of_range'; END IF;
  IF instrument.resolution IS NOT NULL THEN
    steps := (value - instrument.range_min::numeric) / instrument.resolution::numeric;
    IF abs(steps - round(steps)) > 0.0000001 THEN RETURN 'resolution'; END IF;
  END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION public.stage_device_reading(target_execution uuid, capture jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  draft public.calibration_execution_drafts;
  instrument public.instruments;
  stored public.device_reading_reviews;
  source_id text := capture->'device'->>'id';
  session_key text := capture->>'session_id';
  frame_id text := capture->>'id';
  source_time timestamptz;
  bridge_time timestamptz;
  received timestamptz;
  issue text;
  value numeric;
  position integer;
  point jsonb;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'device_review_auth'; END IF;
  IF jsonb_typeof(capture) IS DISTINCT FROM 'object' OR pg_column_size(capture) > 16384
    OR coalesce(length(btrim(source_id)), 0) NOT BETWEEN 1 AND 160
    OR coalesce(length(btrim(session_key)), 0) NOT BETWEEN 1 AND 160
    OR coalesce(length(btrim(frame_id)), 0) NOT BETWEEN 1 AND 160
    OR capture->'target' IS NOT NULL
    OR capture->'adapter'->>'id' IS DISTINCT FROM 'simulator'
    OR capture->'adapter'->>'version' IS DISTINCT FROM '1.0.0'
    OR capture->>'protocol' IS DISTINCT FROM 'simulator-json'
    OR capture->>'transport' IS DISTINCT FROM 'internal'
    OR coalesce(capture->>'quality', '') NOT IN ('valid', 'invalid', 'unstable', 'delayed', 'duplicate', 'frozen', 'out_of_range')
    THEN RAISE EXCEPTION 'device_review_invalid'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array(actor, source_id, session_key)::text, 0));
  SELECT * INTO stored FROM public.device_reading_reviews
    WHERE user_id = actor AND device_id = source_id AND session_id = session_key AND reading_id = frame_id;
  IF FOUND THEN
    IF stored.execution_id <> target_execution THEN RAISE EXCEPTION 'device_review_already_linked'; END IF;
    UPDATE public.device_reading_reviews SET replay_count = replay_count + 1
      WHERE id = stored.id RETURNING * INTO stored;
    RETURN jsonb_build_object('review', to_jsonb(stored), 'replayed', true);
  END IF;

  SELECT * INTO draft FROM public.calibration_execution_drafts
    WHERE id = target_execution AND user_id = actor AND calibration_id IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'device_review_draft_unavailable'; END IF;
  SELECT * INTO STRICT instrument FROM public.instruments
    WHERE id = draft.instrument_id AND user_id = actor FOR SHARE;

  received := clock_timestamp();
  source_time := (capture->>'device_at')::timestamptz;
  bridge_time := (capture->>'received_at')::timestamptz;
  IF capture->>'quality' = 'valid' AND capture->>'quantity' = instrument.variable
    AND capture->>'role' = 'indication' THEN
    value := public.normalize_simulator_indication(capture, btrim(instrument.unit));
    IF value IS NULL THEN
      issue := 'unit';
    ELSE
      capture := jsonb_set(capture, '{normalized}', jsonb_build_object('value', value, 'unit', btrim(instrument.unit)));
    END IF;
  END IF;
  issue := coalesce(issue, public.device_indication_issue(capture, instrument));
  IF issue IS NULL THEN
    issue := CASE
      WHEN bridge_time IS NULL OR NOT isfinite(bridge_time)
        OR (source_time IS NOT NULL AND NOT isfinite(source_time)) THEN 'timestamp'
      WHEN bridge_time > received + interval '5 seconds'
        OR source_time > bridge_time + interval '5 seconds' THEN 'timestamp'
      WHEN bridge_time < received - interval '30 seconds'
        OR source_time < bridge_time - interval '15 seconds' THEN 'delayed'
    END;
  END IF;
  IF issue IS NULL AND source_time IS NOT NULL AND EXISTS (
    SELECT FROM public.device_reading_reviews previous
    WHERE previous.user_id = actor AND previous.device_id = source_id AND previous.session_id = session_key
      AND previous.device_at = source_time AND previous.reading->>'role' = capture->>'role'
      AND previous.reading->'original' = capture->'original' AND previous.status <> 'blocked'
  ) THEN issue := 'frozen'; END IF;

  IF issue IS NULL THEN
    SELECT (ordinal - 1)::integer, item INTO position, point
    FROM jsonb_array_elements(draft.payload->'points') WITH ORDINALITY AS points(item, ordinal)
    WHERE item->'indicated' = 'null'::jsonb AND jsonb_typeof(item->'reference') = 'number'
      AND item->>'phase' IN ('As Found', 'As Left')
      AND item->>'cycle' IN ('Ascendente', 'Descendente')
      AND (item->>'reference')::numeric BETWEEN instrument.range_min::numeric AND instrument.range_max::numeric
    ORDER BY abs((item->>'reference')::numeric - (capture->'normalized'->>'value')::numeric), ordinal
    LIMIT 1;
    IF NOT FOUND THEN issue := 'no_point'; END IF;
  END IF;

  INSERT INTO public.device_reading_reviews (
    user_id, execution_id, draft_version, device_id, session_id, reading_id, device_at, received_at,
    reading, point_position, suggested_point, status, reason, decided_at
  ) VALUES (
    actor, target_execution, draft.version, source_id, session_key, frame_id, source_time, received,
    capture - 'raw_payload', position, point, CASE WHEN issue IS NULL THEN 'pending' ELSE 'blocked' END,
    issue, CASE WHEN issue IS NULL THEN NULL ELSE received END
  ) RETURNING * INTO stored;

  RETURN jsonb_build_object('review', to_jsonb(stored), 'replayed', false);
END;
$$;

CREATE FUNCTION public.resolve_device_reading(review_id uuid, reject_reason text DEFAULT NULL)
RETURNS public.device_reading_reviews LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  stored public.device_reading_reviews;
  draft public.calibration_execution_drafts;
  instrument public.instruments;
  point jsonb;
  updated_point jsonb;
  issue text;
  outcome text;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'device_review_auth'; END IF;
  SELECT * INTO stored FROM public.device_reading_reviews
    WHERE id = review_id AND user_id = actor FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'device_review_unavailable'; END IF;
  IF stored.status <> 'pending' THEN RETURN stored; END IF;

  IF reject_reason IS NOT NULL THEN
    issue := btrim(reject_reason);
    IF length(issue) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'device_review_reason'; END IF;
    outcome := 'rejected';
  ELSE
    SELECT * INTO draft FROM public.calibration_execution_drafts
      WHERE id = stored.execution_id AND user_id = actor AND calibration_id IS NULL FOR UPDATE;
    IF NOT FOUND OR draft.version <> stored.draft_version THEN
      issue := 'draft_changed';
    ELSE
      SELECT * INTO STRICT instrument FROM public.instruments
        WHERE id = draft.instrument_id AND user_id = actor FOR SHARE;
      issue := public.device_indication_issue(stored.reading, instrument);
      point := draft.payload->'points'->stored.point_position;
      IF issue IS NULL AND (point IS DISTINCT FROM stored.suggested_point
        OR (point->>'reference')::numeric NOT BETWEEN instrument.range_min::numeric AND instrument.range_max::numeric)
        THEN issue := 'draft_changed'; END IF;
    END IF;

    IF issue IS NULL THEN
      updated_point := point || jsonb_build_object(
        'indicated', stored.reading->'normalized'->'value',
        'indication_origin', jsonb_build_object('source', left('Simulador · ' || stored.device_id, 160),
          'captured_at', coalesce(stored.device_at, stored.received_at))
      );
      UPDATE public.calibration_execution_drafts
      SET payload = jsonb_set(payload, ARRAY['points', stored.point_position::text], updated_point),
          version = version + 1, updated_at = clock_timestamp()
      WHERE id = draft.id;
    END IF;
    outcome := CASE WHEN issue IS NULL THEN 'confirmed' ELSE 'blocked' END;
  END IF;

  UPDATE public.device_reading_reviews SET status = outcome, reason = issue, decided_at = clock_timestamp()
  WHERE id = stored.id RETURNING * INTO stored;
  RETURN stored;
END;
$$;

REVOKE ALL ON FUNCTION public.normalize_simulator_indication(jsonb, text), public.device_indication_issue(jsonb, public.instruments),
  public.stage_device_reading(uuid, jsonb), public.resolve_device_reading(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stage_device_reading(uuid, jsonb), public.resolve_device_reading(uuid, text) TO authenticated;
