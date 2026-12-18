CREATE FUNCTION public.stage_device_reading(
  target_execution uuid, capture jsonb, target_position integer, expected_version integer
)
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
  simulator boolean := coalesce(capture->'adapter'->>'id' = 'simulator'
    AND capture->>'protocol' = 'simulator-json' AND capture->>'transport' = 'internal', false);
  serial_capture boolean := coalesce(capture->>'transport' = 'web-serial' AND (
    (source_id = 'wika-cpg2500' AND capture->'adapter'->>'id' = source_id
      AND capture->>'protocol' = 'mensor-ascii' AND capture->>'quantity' = 'Pressão')
    OR (source_id = 'novus-n1200' AND capture->'adapter'->>'id' = source_id
      AND capture->>'protocol' = 'modbus-rtu')
    OR (source_id ~ '^novus-fieldlogger-canal-[1-8]$'
      AND capture->'adapter'->>'id' = 'novus-fieldlogger' AND capture->>'protocol' = 'modbus-rtu')
  ), false);
BEGIN
  IF NOT public.can_operate_workspace() THEN RAISE EXCEPTION 'device_review_auth' USING ERRCODE = '42501'; END IF;
  IF jsonb_typeof(capture) IS DISTINCT FROM 'object' OR pg_column_size(capture) > 16384
    OR coalesce(length(btrim(source_id)), 0) NOT BETWEEN 1 AND 160
    OR coalesce(length(btrim(session_key)), 0) NOT BETWEEN 1 AND 160
    OR coalesce(length(btrim(frame_id)), 0) NOT BETWEEN 1 AND 160
    OR capture->'target' IS NOT NULL
    OR capture->'adapter'->>'version' IS DISTINCT FROM '1.0.0'
    OR NOT (simulator OR serial_capture)
    OR (serial_capture AND (target_position IS NULL OR target_position < 1 OR expected_version IS NULL
      OR expected_version < 1 OR capture->>'quality' IS DISTINCT FROM 'valid'))
    OR (simulator AND (target_position IS NOT NULL OR expected_version IS NOT NULL))
    OR coalesce(capture->>'quality', '') NOT IN ('valid', 'invalid', 'unstable', 'delayed', 'duplicate', 'frozen', 'out_of_range')
    THEN RAISE EXCEPTION 'device_review_invalid'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array(actor, source_id, session_key)::text, 0));
  SELECT * INTO stored FROM public.device_reading_reviews
    WHERE user_id = actor AND device_id = source_id AND session_id = session_key AND reading_id = frame_id;
  IF FOUND THEN
    IF stored.execution_id <> target_execution THEN RAISE EXCEPTION 'device_review_already_linked'; END IF;
    IF NOT EXISTS (
      SELECT FROM public.calibration_execution_drafts AS execution
      WHERE execution.id = target_execution AND execution.user_id = actor
        AND public.can_operate_instrument_scope(execution.workspace_unit_id)
    ) THEN
      RAISE EXCEPTION 'device_review_forbidden' USING ERRCODE = '42501';
    END IF;
    IF serial_capture AND (stored.point_position IS DISTINCT FROM target_position - 1
      OR stored.draft_version <> expected_version) THEN
      RAISE EXCEPTION 'device_review_already_linked';
    END IF;
    UPDATE public.device_reading_reviews SET replay_count = replay_count + 1
      WHERE id = stored.id RETURNING * INTO stored;
    RETURN jsonb_build_object('review', to_jsonb(stored), 'replayed', true);
  END IF;

  SELECT * INTO draft FROM public.calibration_execution_drafts
    WHERE id = target_execution AND user_id = actor AND calibration_id IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'device_review_draft_unavailable'; END IF;
  IF NOT public.can_operate_instrument_scope(draft.workspace_unit_id) THEN
    RAISE EXCEPTION 'device_review_forbidden' USING ERRCODE = '42501';
  END IF;
  IF serial_capture AND draft.version <> expected_version THEN RAISE EXCEPTION 'device_review_stale'; END IF;
  SELECT * INTO STRICT instrument FROM public.instruments
    WHERE id = draft.instrument_id AND user_id = actor FOR SHARE;

  received := clock_timestamp();
  source_time := (capture->>'device_at')::timestamptz;
  bridge_time := (capture->>'received_at')::timestamptz;
  IF capture->>'quality' = 'valid' AND capture->>'quantity' = instrument.variable
    AND capture->>'role' = 'indication' THEN
    IF simulator THEN
      value := public.normalize_simulator_indication(capture, btrim(instrument.unit));
    ELSIF capture->'original'->>'unit' = btrim(instrument.unit)
      AND jsonb_typeof(capture->'original'->'value') = 'number' THEN
      value := (capture->'original'->>'value')::numeric;
    END IF;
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
    WHERE (target_position IS NULL OR ordinal = target_position)
      AND item->'indicated' = 'null'::jsonb AND jsonb_typeof(item->'reference') = 'number'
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
    capture - 'raw_payload', coalesce(position, target_position - 1), point, CASE WHEN issue IS NULL THEN 'pending' ELSE 'blocked' END,
    issue, CASE WHEN issue IS NULL THEN NULL ELSE received END
  ) RETURNING * INTO stored;

  RETURN jsonb_build_object('review', to_jsonb(stored), 'replayed', false);
END;
$$;

REVOKE ALL ON FUNCTION public.stage_device_reading(uuid, jsonb, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.stage_device_reading(uuid, jsonb, integer, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.stage_device_reading(target_execution uuid, capture jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$
  SELECT public.stage_device_reading(target_execution, capture, NULL::integer, NULL::integer);
$$;

CREATE OR REPLACE FUNCTION public.resolve_device_reading(review_id uuid, reject_reason text DEFAULT NULL)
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
  IF NOT public.can_operate_workspace() THEN RAISE EXCEPTION 'device_review_auth' USING ERRCODE = '42501'; END IF;
  SELECT * INTO stored FROM public.device_reading_reviews
    WHERE id = review_id AND user_id = actor FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'device_review_unavailable'; END IF;
  IF NOT EXISTS (
    SELECT FROM public.calibration_execution_drafts AS execution
    WHERE execution.id = stored.execution_id AND execution.user_id = actor
      AND public.can_operate_instrument_scope(execution.workspace_unit_id)
  ) THEN
    RAISE EXCEPTION 'device_review_forbidden' USING ERRCODE = '42501';
  END IF;
  IF stored.status <> 'pending' THEN RETURN stored; END IF;

  IF reject_reason IS NOT NULL THEN
    issue := btrim(reject_reason);
    IF length(issue) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'device_review_reason'; END IF;
    outcome := 'rejected';
  ELSIF stored.reading->>'transport' = 'web-serial' AND stored.received_at < clock_timestamp() - interval '2 minutes' THEN
    issue := 'delayed';
    outcome := 'blocked';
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
        'indication_origin', jsonb_build_object('source', left(CASE WHEN stored.reading->>'transport' = 'web-serial'
            THEN 'Porta serial · ' ELSE 'Simulador · ' END || stored.device_id, 160),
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
