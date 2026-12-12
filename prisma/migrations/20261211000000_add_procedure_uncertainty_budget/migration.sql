ALTER TABLE public.calibration_procedure_revisions ADD COLUMN uncertainty_budget JSONB;

CREATE FUNCTION public.calculate_procedure_uncertainty(budget JSONB)
RETURNS JSONB LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  k NUMERIC;
  component JSONB;
  mode TEXT;
  description TEXT;
  source_unit TEXT;
  magnitude NUMERIC;
  sensitivity NUMERIC;
  divisor NUMERIC;
  standard_uncertainty NUMERIC;
  contribution NUMERIC;
  sum_squares NUMERIC := 0;
  combined NUMERIC;
  expanded NUMERIC;
  components JSONB := '[]'::jsonb;
  float_limit CONSTANT NUMERIC := 1.7976931348623157e308;
BEGIN
  IF budget IS NULL OR budget = 'null'::jsonb THEN
    RETURN NULL;
  END IF;
  IF jsonb_typeof(budget) IS DISTINCT FROM 'object'
     OR jsonb_typeof(budget->'coverage_factor') IS DISTINCT FROM 'number'
     OR jsonb_typeof(budget->'components') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'procedure_uncertainty_invalid' USING ERRCODE = '22023';
  END IF;

  k := (budget->>'coverage_factor')::numeric;
  IF k < 1 OR k > float_limit OR jsonb_array_length(budget->'components') NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'procedure_uncertainty_invalid' USING ERRCODE = '22023';
  END IF;

  FOR component IN SELECT value FROM jsonb_array_elements(budget->'components')
  LOOP
    IF jsonb_typeof(component) IS DISTINCT FROM 'object'
       OR jsonb_typeof(component->'description') IS DISTINCT FROM 'string'
       OR jsonb_typeof(component->'unit') IS DISTINCT FROM 'string'
       OR jsonb_typeof(component->'magnitude') IS DISTINCT FROM 'number'
       OR jsonb_typeof(component->'sensitivity') IS DISTINCT FROM 'number' THEN
      RAISE EXCEPTION 'procedure_uncertainty_invalid' USING ERRCODE = '22023';
    END IF;

    description := btrim(component->>'description');
    source_unit := btrim(component->>'unit');
    mode := component->>'basis';
    magnitude := (component->>'magnitude')::numeric;
    sensitivity := (component->>'sensitivity')::numeric;
    IF description !~ '[^[:space:]]' OR char_length(description) > 120
       OR source_unit !~ '[^[:space:]]' OR char_length(source_unit) > 32
       OR magnitude < 0 OR magnitude > float_limit OR abs(sensitivity) > float_limit
       OR mode IS NULL OR mode NOT IN ('standard', 'rectangular', 'triangular', 'expanded') THEN
      RAISE EXCEPTION 'procedure_uncertainty_invalid' USING ERRCODE = '22023';
    END IF;

    divisor := NULL;
    IF mode = 'expanded' THEN
      IF jsonb_typeof(component->'source_coverage_factor') IS DISTINCT FROM 'number' THEN
        RAISE EXCEPTION 'procedure_uncertainty_invalid' USING ERRCODE = '22023';
      END IF;
      divisor := (component->>'source_coverage_factor')::numeric;
      IF divisor < 1 OR divisor > float_limit THEN
        RAISE EXCEPTION 'procedure_uncertainty_invalid' USING ERRCODE = '22023';
      END IF;
    END IF;

    standard_uncertainty := magnitude / CASE mode
      WHEN 'expanded' THEN divisor
      WHEN 'rectangular' THEN sqrt(3::numeric)
      WHEN 'triangular' THEN sqrt(6::numeric)
      ELSE 1
    END;
    contribution := standard_uncertainty * sensitivity;
    sum_squares := sum_squares + contribution * contribution;
    components := components || jsonb_build_array(jsonb_build_object(
      'description', description, 'unit', source_unit, 'basis', mode, 'magnitude', magnitude,
      'sensitivity', sensitivity, 'source_coverage_factor', divisor
    ));
  END LOOP;

  combined := sqrt(sum_squares);
  expanded := combined * k;
  IF combined > float_limit OR expanded > float_limit THEN
    RAISE EXCEPTION 'procedure_uncertainty_invalid' USING ERRCODE = '22023';
  END IF;

  RETURN jsonb_build_object(
    'version', 1, 'coverage_factor', k, 'components', components,
    'combined_uncertainty', combined, 'expanded_uncertainty', expanded
  );
END;
$$;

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
    procedure_id, user_id, revision, title, quantity, unit, range_min, range_max, method, acceptance_criteria, responsible, measurement_plan, uncertainty_budget, created_by
  ) VALUES (
    target_procedure, actor, previous.revision + 1, previous.title, previous.quantity, previous.unit,
    previous.range_min, previous.range_max, previous.method, previous.acceptance_criteria, previous.responsible,
    coalesce(previous.measurement_plan, public.default_procedure_measurement_plan()), previous.uncertainty_budget, actor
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
      measurement_plan = coalesce(draft->'measurement_plan', measurement_plan),
      uncertainty_budget = CASE WHEN draft ? 'uncertainty_budget'
        THEN public.calculate_procedure_uncertainty(draft->'uncertainty_budget') ELSE uncertainty_budget END,
      updated_at = clock_timestamp()
  WHERE id = target_revision AND user_id = auth.uid() AND published_at IS NULL AND updated_at = expected_updated_at;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'procedure_draft_changed' USING ERRCODE = '22023';
  END IF;
END;
$$;
