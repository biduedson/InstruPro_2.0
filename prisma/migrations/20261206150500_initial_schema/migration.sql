ALTER ROLE postgres SET search_path TO auth, public, extensions;

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT '',
  job_title TEXT NOT NULL DEFAULT '',
  company TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.instruments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid(),
  tag TEXT NOT NULL,
  description TEXT NOT NULL,
  manufacturer TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  serial_number TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  area TEXT NOT NULL,
  variable TEXT NOT NULL CHECK (variable IN ('Pressão', 'Temperatura', 'Vazão', 'Nível')),
  range_min DOUBLE PRECISION NOT NULL,
  range_max DOUBLE PRECISION NOT NULL,
  unit TEXT NOT NULL,
  output_signal TEXT NOT NULL DEFAULT '4–20 mA',
  tolerance DOUBLE PRECISION NOT NULL CHECK (tolerance > 0),
  frequency_months INTEGER NOT NULL DEFAULT 12 CHECK (frequency_months BETWEEN 1 AND 120),
  last_calibration DATE,
  next_calibration DATE,
  technician TEXT NOT NULL DEFAULT '',
  last_result TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT instruments_user_id_tag_key UNIQUE (user_id, tag),
  CONSTRAINT instruments_id_user_id_key UNIQUE (id, user_id),
  CONSTRAINT instruments_range_check CHECK (range_max > range_min)
);

CREATE INDEX IF NOT EXISTS instruments_user ON public.instruments (user_id);

CREATE TABLE IF NOT EXISTS public.calibrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid(),
  instrument_id UUID NOT NULL,
  certificate_number TEXT NOT NULL UNIQUE,
  execution_date DATE NOT NULL,
  technician TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  client TEXT NOT NULL DEFAULT '',
  standard TEXT NOT NULL,
  traceability TEXT NOT NULL DEFAULT '',
  procedure TEXT NOT NULL,
  ambient_temperature TEXT NOT NULL DEFAULT '',
  humidity TEXT NOT NULL DEFAULT '',
  observations TEXT NOT NULL DEFAULT '',
  snapshot JSONB NOT NULL,
  points JSONB NOT NULL,
  result TEXT NOT NULL DEFAULT 'Reprovado',
  max_error DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT calibrations_instrument_id_user_id_fkey
    FOREIGN KEY (instrument_id, user_id)
    REFERENCES public.instruments (id, user_id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS calibrations_instrument
  ON public.calibrations (instrument_id, user_id);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.instruments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calibrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_own ON public.profiles
  FOR ALL TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

CREATE POLICY instruments_own ON public.instruments
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY calibrations_read ON public.calibrations
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY calibrations_insert ON public.calibrations
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

GRANT ALL ON TABLE public.profiles TO authenticated, service_role, postgres;
GRANT ALL ON TABLE public.instruments TO authenticated, service_role, postgres;
GRANT ALL ON TABLE public.calibrations TO authenticated, service_role, postgres;

GRANT SELECT ON TABLE public.profiles TO anon;
GRANT SELECT ON TABLE public.instruments TO anon;
GRANT SELECT ON TABLE public.calibrations TO anon;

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
    OR NEW.execution_date > CURRENT_DATE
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
    AND (last_calibration IS NULL OR NEW.execution_date >= last_calibration);

  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_calibration_before
  BEFORE INSERT ON public.calibrations
  FOR EACH ROW EXECUTE FUNCTION public.validate_calibration();

REVOKE EXECUTE ON FUNCTION public.validate_calibration()
  FROM PUBLIC, anon, authenticated;
