SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS owner_id \gset
INSERT INTO public.profiles (id, display_name, job_title)
VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;
SELECT set_config('stage_one.date', ((statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date - 5)::text, false) AS run_date \gset

INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES ('ORDER-01', 'Order check', 'Test', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id AS instrument_id \gset

SELECT format(
    'INSERT INTO public.calibrations (instrument_id, certificate_number, execution_date, technician, standard, procedure, points)
     VALUES (%L, %L, %L, %L, %L, %L, %L)',
    :'instrument_id', gen_random_uuid(), :'run_date'::date + run.day_offset,
    'Test operator', 'Test standard', 'Test procedure',
    (
        SELECT jsonb_agg(jsonb_build_object(
            'reference', samples.reference, 'indicated', samples.reference + run.error,
            'uncertainty', 0.5, 'phase', 'As Found', 'cycle', cycles.cycle
        ))
        FROM (VALUES (0), (25), (50), (75), (100)) AS samples(reference)
        CROSS JOIN (VALUES ('Ascendente'), ('Descendente')) AS cycles(cycle)
    )
)
FROM (VALUES (1, 1, 0.5), (2, 0, 1.0)) AS run(sequence, day_offset, error)
ORDER BY run.sequence
\gexec

DO $$ BEGIN
    IF (SELECT last_result FROM public.instruments WHERE tag = 'ORDER-01') IS DISTINCT FROM 'Aprovado' THEN
        RAISE EXCEPTION 'An older rejection overwrote a later approval.';
    END IF;
END $$;

INSERT INTO public.calibrations (instrument_id, certificate_number, execution_date, technician, standard, procedure, points)
  SELECT instrument_id, gen_random_uuid()::text, execution_date + 1, technician, standard, procedure, points
  FROM public.calibrations WHERE instrument_id = :'instrument_id' AND result = 'Reprovado';

DO $$ BEGIN
    IF (SELECT last_result FROM public.instruments WHERE tag = 'ORDER-01') IS DISTINCT FROM 'Reprovado' THEN
        RAISE EXCEPTION 'A same-day event did not use insertion order.';
    END IF;
    IF (SELECT last_calibration FROM public.instruments WHERE tag = 'ORDER-01')
        IS DISTINCT FROM current_setting('stage_one.date')::date + 1 THEN
        RAISE EXCEPTION 'A rejection cleared the last approved date.';
    END IF;
END $$;
