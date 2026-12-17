SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS owner_id \gset
INSERT INTO public.profiles (id, display_name, job_title)
VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;

INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
VALUES ('TEST-01', 'Synthetic pressure instrument', 'Test bench', 'Pressão', 0, 100, 'bar', 1)
RETURNING id AS instrument_id \gset

-- Run as separate INSERT statements in the chosen registration order.
SELECT format(
    'INSERT INTO public.calibrations (instrument_id, certificate_number, execution_date, technician, standard, procedure, points)
     VALUES (%L, %L, %L, %L, %L, %L, %L)',
    :'instrument_id', gen_random_uuid(), (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date - run.days_ago,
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
FROM (VALUES (1, 4, 0.5), (2, 1, 1.0), (3, 2, 0.5)) AS run(sequence, days_ago, error)
ORDER BY run.sequence
\gexec

SELECT set_config('baseline.instrument_id', :'instrument_id', false) AS fixture_id \gset
SELECT set_config('baseline.expected_result', :'expected_result', false) AS expectation \gset
DO $$
DECLARE
    fixture_id uuid := current_setting('baseline.instrument_id')::uuid;
    expected_result text := current_setting('baseline.expected_result');
    current_day date := (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
    IF (SELECT count(*) FROM public.calibrations WHERE instrument_id = fixture_id) <> 3 THEN
        RAISE EXCEPTION 'Calibration history should contain all three executions.';
    END IF;
    IF (SELECT result FROM public.calibrations WHERE instrument_id = fixture_id AND execution_date = current_day - 4) IS DISTINCT FROM 'Aprovado' THEN
        RAISE EXCEPTION 'Boundary case should be approved.';
    END IF;
    IF (SELECT result FROM public.calibrations WHERE instrument_id = fixture_id AND execution_date = current_day - 1) IS DISTINCT FROM 'Reprovado' THEN
        RAISE EXCEPTION 'Latest execution should be rejected.';
    END IF;
    IF (SELECT result FROM public.calibrations WHERE instrument_id = fixture_id AND execution_date = current_day - 2) IS DISTINCT FROM 'Aprovado' THEN
        RAISE EXCEPTION 'Retroactive approval must be present in the history.';
    END IF;
    IF (SELECT last_result FROM public.instruments WHERE id = fixture_id) IS DISTINCT FROM expected_result THEN
        RAISE EXCEPTION 'Unexpected operational result after the retroactive approval.';
    END IF;
    IF expected_result = 'Reprovado' AND EXISTS (
        SELECT 1 FROM public.instruments
        WHERE id = fixture_id AND (
            last_calibration IS DISTINCT FROM current_day - 4
            OR next_calibration IS DISTINCT FROM ((current_day - 4) + interval '12 months')::date
        )
    ) THEN
        RAISE EXCEPTION 'Retroactive execution changed the operational dates.';
    END IF;
END $$;


-- Verify immutable history under the same account that created the records.
DO $$
DECLARE
    fixture_id uuid := current_setting('baseline.instrument_id')::uuid;
BEGIN
    UPDATE public.calibrations SET result = 'Aprovado' WHERE instrument_id = fixture_id;
    IF FOUND THEN RAISE EXCEPTION 'Calibration history is editable.'; END IF;
    DELETE FROM public.calibrations WHERE instrument_id = fixture_id;
    IF FOUND THEN RAISE EXCEPTION 'Calibration history is deletable.'; END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS other_user \gset
INSERT INTO public.profiles (id, display_name, job_title)
VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM public.instruments) OR EXISTS (SELECT 1 FROM public.calibrations) THEN
        RAISE EXCEPTION 'Other account can see the calibration or instrument.';
    END IF;
END $$;
