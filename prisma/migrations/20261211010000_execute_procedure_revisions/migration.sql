ALTER TABLE public.calibrations
  ADD COLUMN procedure_revision_id uuid,
  ADD COLUMN procedure_snapshot jsonb,
  ADD CONSTRAINT calibrations_procedure_revision_fkey
    FOREIGN KEY (procedure_revision_id) REFERENCES public.calibration_procedure_revisions (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT calibrations_procedure_snapshot_pair
    CHECK ((procedure_revision_id IS NULL) = (procedure_snapshot IS NULL));

CREATE INDEX calibrations_procedure_revision ON public.calibrations (procedure_revision_id);

CREATE OR REPLACE FUNCTION public.validate_calibration()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  inst public.instruments;
  revision public.calibration_procedure_revisions;
  procedure_code text;
  plan jsonb;
  point_count integer;
  point_number integer;
  repetition_count integer;
  expected_reference double precision;
  reference_value double precision;
  canonical_points jsonb := '[]'::jsonb;
  p jsonb;
  err double precision;
  uncertainty double precision;
  span double precision;
  phase text;
  worst double precision := 0;
  seen integer;
BEGIN
  SELECT * INTO inst
  FROM public.instruments
  WHERE id = NEW.instrument_id AND user_id = NEW.user_id
  FOR UPDATE;

  IF NOT FOUND
    OR NEW.execution_date > (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date
    OR length(trim(NEW.technician)) = 0
    OR length(trim(NEW.standard)) = 0
    OR (NEW.procedure_revision_id IS NULL AND length(trim(NEW.procedure)) = 0) THEN
    RAISE EXCEPTION 'Dados de calibração inválidos';
  END IF;

  NEW.snapshot = to_jsonb(inst);
  span = inst.range_max - inst.range_min;

  IF NEW.procedure_revision_id IS NULL THEN
    NEW.procedure_snapshot = NULL;
    IF jsonb_typeof(NEW.points) <> 'array' OR jsonb_array_length(NEW.points) < 10 THEN
      RAISE EXCEPTION 'Informe ao menos cinco pontos ascendentes e descendentes';
    END IF;
  ELSE
    SELECT r.* INTO revision
    FROM public.calibration_procedure_revisions r
    WHERE r.id = NEW.procedure_revision_id AND r.user_id = NEW.user_id
      AND r.published_at IS NOT NULL AND r.measurement_plan IS NOT NULL;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'procedure_revision_unavailable';
    END IF;
    IF revision.quantity IS DISTINCT FROM inst.variable
      OR BTRIM(revision.unit) IS DISTINCT FROM BTRIM(inst.unit)
      OR revision.range_min IS NULL OR revision.range_min > inst.range_min
      OR revision.range_max IS NULL OR revision.range_max < inst.range_max THEN
      RAISE EXCEPTION 'procedure_revision_incompatible';
    END IF;

    SELECT code INTO STRICT procedure_code
    FROM public.calibration_procedures
    WHERE id = revision.procedure_id AND user_id = revision.user_id;

    plan = revision.measurement_plan;
    point_count = jsonb_array_length(plan->'points');
    repetition_count = (plan->>'repetitions')::integer;
    IF jsonb_typeof(NEW.points) IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'procedure_measurement_grid_mismatch';
    END IF;
    IF jsonb_array_length(NEW.points) <> point_count * repetition_count
      * jsonb_array_length(plan->'phases') * jsonb_array_length(plan->'cycles') THEN
      RAISE EXCEPTION 'procedure_measurement_grid_mismatch';
    END IF;

    NEW.procedure = format('%s · rev. %s · %s', procedure_code, revision.revision, revision.title);
    NEW.procedure_snapshot = jsonb_build_object(
      'code', procedure_code, 'revision', revision.revision, 'title', revision.title,
      'published_at', revision.published_at, 'quantity', revision.quantity, 'unit', revision.unit,
      'range_min', revision.range_min, 'range_max', revision.range_max, 'method', revision.method,
      'acceptance_criteria', revision.acceptance_criteria, 'responsible', revision.responsible,
      'measurement_plan', plan, 'uncertainty_budget', revision.uncertainty_budget
    );
  END IF;

  phase = CASE
    WHEN EXISTS (
      SELECT 1
      FROM jsonb_array_elements(NEW.points) x
      WHERE x->>'phase' = 'As Left'
    ) THEN 'As Left'
    ELSE 'As Found'
  END;

  FOR p IN SELECT * FROM jsonb_array_elements(NEW.points) LOOP
    IF p->>'phase' NOT IN ('As Found', 'As Left')
      OR p->>'cycle' NOT IN ('Ascendente', 'Descendente')
      OR p->>'indicated' IS NULL
      OR p->>'reference' IS NULL
      OR p->>'uncertainty' IS NULL
      OR (p->>'uncertainty')::float < 0
      OR (p->>'reference')::float < inst.range_min
      OR (p->>'reference')::float > inst.range_max THEN
      RAISE EXCEPTION 'Medição inválida';
    END IF;

    reference_value = (p->>'reference')::float;
    IF plan IS NOT NULL THEN
      IF NOT COALESCE((plan->'phases') ? (p->>'phase'), false)
        OR NOT COALESCE((plan->'cycles') ? (p->>'cycle'), false)
        OR jsonb_typeof(p->'point_index') IS DISTINCT FROM 'number'
        OR COALESCE(p->>'point_index', '') !~ '^[1-9][0-9]{0,2}$'
        OR jsonb_typeof(p->'repetition') IS DISTINCT FROM 'number'
        OR COALESCE(p->>'repetition', '') !~ '^[1-9][0-9]{0,2}$' THEN
        RAISE EXCEPTION 'procedure_measurement_grid_mismatch';
      END IF;
      point_number = (p->>'point_index')::integer;
      IF point_number > point_count OR (p->>'repetition')::integer > repetition_count THEN
        RAISE EXCEPTION 'procedure_measurement_grid_mismatch';
      END IF;

      -- A published percentage applies to the instrument range at execution.
      expected_reference = CASE (plan->'points'->>(point_number - 1))::float
        WHEN 0 THEN inst.range_min
        WHEN 100 THEN inst.range_max
        ELSE inst.range_min + span * ((plan->'points'->>(point_number - 1))::float / 100)
      END;
      IF abs(expected_reference - reference_value) / span > 1e-12 THEN
        RAISE EXCEPTION 'procedure_measurement_grid_mismatch';
      END IF;
      reference_value = expected_reference;
      canonical_points = canonical_points || jsonb_set(p, '{reference}', to_jsonb(reference_value));
    END IF;

    err = abs((p->>'indicated')::float - reference_value) / span * 100;
    uncertainty = (p->>'uncertainty')::float / span * 100;

    IF err::text IN ('NaN', 'Infinity', '-Infinity')
      OR uncertainty::text IN ('NaN', 'Infinity', '-Infinity') THEN
      RAISE EXCEPTION 'Medição não finita';
    END IF;

    IF p->>'phase' = phase THEN
      worst = greatest(worst, err + uncertainty);
    END IF;
  END LOOP;

  IF plan IS NOT NULL THEN
    -- Membership and cardinality were checked above. Distinct tuples prove the grid is complete.
    IF (
      SELECT count(DISTINCT (x->>'phase', x->>'cycle', x->>'point_index', x->>'repetition'))
      FROM jsonb_array_elements(canonical_points) x
    ) <> jsonb_array_length(canonical_points) THEN
      RAISE EXCEPTION 'procedure_measurement_grid_mismatch';
    END IF;
    NEW.points = canonical_points;
  ELSE
    FOR p IN
      SELECT DISTINCT jsonb_build_object('phase', x->>'phase')
      FROM jsonb_array_elements(NEW.points) x
    LOOP
      FOR seen IN 0..4 LOOP
        IF (
          SELECT count(*)
          FROM jsonb_array_elements(NEW.points) x
          WHERE x->>'phase' = p->>'phase'
            AND abs((x->>'reference')::float - (inst.range_min + span * seen / 4)) < 0.000001
            AND x->>'cycle' = 'Ascendente'
        ) <> 1
        OR (
          SELECT count(*)
          FROM jsonb_array_elements(NEW.points) x
          WHERE x->>'phase' = p->>'phase'
            AND abs((x->>'reference')::float - (inst.range_min + span * seen / 4)) < 0.000001
            AND x->>'cycle' = 'Descendente'
        ) <> 1 THEN
          RAISE EXCEPTION 'Pontos padrão incompletos ou duplicados';
        END IF;
      END LOOP;
    END LOOP;
  END IF;

  NEW.max_error = worst;
  NEW.result = CASE WHEN worst <= inst.tolerance THEN 'Aprovado' ELSE 'Reprovado' END;

  UPDATE public.instruments
  SET last_result = NEW.result,
      last_calibration = CASE
        WHEN NEW.result = 'Aprovado' THEN NEW.execution_date
        ELSE last_calibration
      END,
      next_calibration = CASE
        WHEN NEW.result = 'Aprovado'
          THEN (NEW.execution_date + make_interval(months => inst.frequency_months))::date
        ELSE next_calibration
      END
  WHERE id = inst.id
    AND (last_calibration IS NULL OR NEW.execution_date >= last_calibration)
    AND NOT EXISTS (
      SELECT 1
      FROM public.calibrations AS previous
      WHERE previous.instrument_id = inst.id
        AND previous.user_id = inst.user_id
        AND previous.execution_date > NEW.execution_date
    );

  RETURN NEW;
END;
$$;
