-- Older executions remain in history without replacing a more recent outcome.
-- On the same date, the last insert under the instrument lock remains decisive.
CREATE INDEX calibrations_instrument_execution_date
  ON public.calibrations (instrument_id, user_id, execution_date DESC);

CREATE OR REPLACE FUNCTION public.validate_calibration()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  inst public.instruments;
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
    OR length(trim(NEW.procedure)) = 0 THEN
    RAISE EXCEPTION 'Dados de calibração inválidos';
  END IF;

  NEW.snapshot = to_jsonb(inst);
  span = inst.range_max - inst.range_min;

  IF jsonb_typeof(NEW.points) <> 'array' OR jsonb_array_length(NEW.points) < 10 THEN
    RAISE EXCEPTION 'Informe ao menos cinco pontos ascendentes e descendentes';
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

    err = abs((p->>'indicated')::float - (p->>'reference')::float) / span * 100;
    uncertainty = (p->>'uncertainty')::float / span * 100;

    IF err::text IN ('NaN', 'Infinity', '-Infinity')
      OR uncertainty::text IN ('NaN', 'Infinity', '-Infinity') THEN
      RAISE EXCEPTION 'Medição não finita';
    END IF;

    IF p->>'phase' = phase THEN
      worst = greatest(worst, err + uncertainty);
    END IF;
  END LOOP;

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
