CREATE FUNCTION public.default_procedure_measurement_plan()
RETURNS JSONB LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT '{"points":[0,25,50,75,100],"cycles":["Ascendente","Descendente"],"repetitions":1,"phases":["As Found"]}'::jsonb
$$;

CREATE FUNCTION public.valid_procedure_measurement_plan(plan JSONB)
RETURNS BOOLEAN LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  repeats NUMERIC;
  points JSONB := plan->'points';
  cycles JSONB := plan->'cycles';
  phases JSONB := plan->'phases';
BEGIN
  IF jsonb_typeof(plan) IS DISTINCT FROM 'object'
     OR jsonb_typeof(points) IS DISTINCT FROM 'array'
     OR jsonb_typeof(cycles) IS DISTINCT FROM 'array'
     OR jsonb_typeof(phases) IS DISTINCT FROM 'array'
     OR jsonb_typeof(plan->'repetitions') IS DISTINCT FROM 'number' THEN
    RETURN FALSE;
  END IF;

  repeats := (plan->>'repetitions')::numeric;
  IF repeats < 1 OR repeats <> trunc(repeats)
     OR jsonb_array_length(points) = 0 OR jsonb_array_length(cycles) = 0 OR jsonb_array_length(phases) = 0
     OR repeats * jsonb_array_length(points) * jsonb_array_length(cycles) * jsonb_array_length(phases) > 100
     OR NOT (cycles <@ '["Ascendente","Descendente"]'::jsonb)
     OR NOT (phases <@ '["As Found","As Left"]'::jsonb)
     OR jsonb_array_length(cycles) <> (SELECT count(DISTINCT value) FROM jsonb_array_elements(cycles))
     OR jsonb_array_length(phases) <> (SELECT count(DISTINCT value) FROM jsonb_array_elements(phases))
     OR EXISTS (SELECT FROM jsonb_array_elements(points) WHERE jsonb_typeof(value) <> 'number') THEN
    RETURN FALSE;
  END IF;

  RETURN jsonb_array_length(points) = (SELECT count(DISTINCT value) FROM jsonb_array_elements(points))
    AND NOT EXISTS (SELECT FROM jsonb_array_elements(points) WHERE value::numeric NOT BETWEEN 0 AND 100);
END;
$$;

-- Earlier publications had no explicit plan. Keep that historical distinction.
ALTER TABLE public.calibration_procedure_revisions
  ADD COLUMN measurement_plan JSONB,
  ADD CONSTRAINT calibration_procedure_measurement_plan_check CHECK (
    measurement_plan IS NULL OR public.valid_procedure_measurement_plan(measurement_plan)
  );
ALTER TABLE public.calibration_procedure_revisions
  ALTER COLUMN measurement_plan SET DEFAULT public.default_procedure_measurement_plan();

CREATE OR REPLACE FUNCTION public.start_calibration_procedure_revision(target_procedure UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor UUID := auth.uid();
  previous public.calibration_procedure_revisions;
  revision_key UUID;
BEGIN
  PERFORM 1 FROM public.calibration_procedures WHERE id = target_procedure AND user_id = actor FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'procedure_unavailable' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO previous FROM public.calibration_procedure_revisions
    WHERE procedure_id = target_procedure ORDER BY revision DESC LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'procedure_unavailable' USING ERRCODE = '22023';
  END IF;
  IF previous.published_at IS NULL THEN
    RETURN previous.id;
  END IF;

  INSERT INTO public.calibration_procedure_revisions (
    procedure_id, user_id, revision, title, quantity, unit, range_min, range_max, method, acceptance_criteria, responsible, measurement_plan, created_by
  ) VALUES (
    target_procedure, actor, previous.revision + 1, previous.title, previous.quantity, previous.unit,
    previous.range_min, previous.range_max, previous.method, previous.acceptance_criteria, previous.responsible,
    coalesce(previous.measurement_plan, public.default_procedure_measurement_plan()), actor
  ) RETURNING id INTO revision_key;
  RETURN revision_key;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_calibration_procedure_draft(target_revision UUID, expected_updated_at TIMESTAMPTZ, draft JSONB)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.calibration_procedure_revisions
  SET title = btrim(draft->>'title'), quantity = NULLIF(draft->>'quantity', ''),
      unit = coalesce(btrim(draft->>'unit'), ''),
      range_min = (draft->>'range_min')::double precision, range_max = (draft->>'range_max')::double precision,
      method = coalesce(btrim(draft->>'method'), ''), acceptance_criteria = coalesce(btrim(draft->>'acceptance_criteria'), ''),
      responsible = coalesce(btrim(draft->>'responsible'), ''),
      measurement_plan = coalesce(draft->'measurement_plan', measurement_plan), updated_at = clock_timestamp()
  WHERE id = target_revision AND user_id = auth.uid() AND published_at IS NULL AND updated_at = expected_updated_at;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'procedure_draft_changed' USING ERRCODE = '22023';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_calibration_procedure_revision(target_revision UUID, expected_updated_at TIMESTAMPTZ)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor UUID := auth.uid();
BEGIN
  IF actor IS NULL OR NOT EXISTS (SELECT FROM public.profiles WHERE id = actor AND role = 'admin' FOR SHARE) THEN
    RAISE EXCEPTION 'procedure_authorization_required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.calibration_procedure_revisions
  SET published_at = clock_timestamp(), published_by = actor, updated_at = clock_timestamp(),
      measurement_plan = coalesce(measurement_plan, public.default_procedure_measurement_plan())
  WHERE id = target_revision AND user_id = actor AND published_at IS NULL AND updated_at = expected_updated_at;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'procedure_draft_changed' USING ERRCODE = '22023';
  END IF;
END;
$$;
