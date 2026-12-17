-- The restored database already contains instruments and calibrations.
DO $$
BEGIN
    IF (SELECT count(*) FROM public.instruments) <> 2 OR EXISTS (
        SELECT 1 FROM public.instruments
        WHERE resolution IS NOT NULL OR criticality IS NOT NULL
           OR responsible IS NOT NULL OR operational_status IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'Registry migration changed existing instruments.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.calibrations WHERE snapshot ? 'operational_status') THEN
        RAISE EXCEPTION 'Registry migration rewrote historical snapshots.';
    END IF;
END $$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS owner_id \gset
INSERT INTO public.profiles (id, display_name, job_title)
VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;

INSERT INTO public.instruments (
    tag, description, area, variable, range_min, range_max, unit, tolerance,
    resolution, criticality, responsible, operational_status, next_calibration
) VALUES (
    'REGISTRY-01', 'Synthetic instrument', 'Test bench', 'Pressão', 0, 100, 'bar', 1,
    0.01, 'Alta', 'Test operator', 'Bloqueado', CURRENT_DATE + 90
);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public.instruments
        WHERE tag = 'REGISTRY-01' AND resolution = 0.01 AND criticality = 'Alta'
            AND responsible = 'Test operator' AND operational_status = 'Bloqueado'
            AND next_calibration = CURRENT_DATE + 90
    ) THEN
        RAISE EXCEPTION 'Registry values or independent calibration date did not persist.';
    END IF;

    BEGIN
        UPDATE public.instruments SET resolution = 'NaN'::double precision WHERE tag = 'REGISTRY-01';
        RAISE EXCEPTION 'Non-finite resolution should be rejected.';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    BEGIN
        UPDATE public.instruments SET operational_status = 'Em dia' WHERE tag = 'REGISTRY-01';
        RAISE EXCEPTION 'Calibration status should not be an operational status.';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    UPDATE public.instruments
      SET resolution = NULL, criticality = NULL, responsible = NULL, operational_status = NULL
      WHERE tag = 'REGISTRY-01';
    IF NOT EXISTS (
        SELECT 1 FROM public.instruments
        WHERE tag = 'REGISTRY-01' AND resolution IS NULL AND criticality IS NULL
          AND responsible IS NULL AND operational_status IS NULL AND next_calibration = CURRENT_DATE + 90
    ) THEN
        RAISE EXCEPTION 'Optional registry fields could not be cleared.';
    END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS other_user \gset
INSERT INTO public.profiles (id, display_name, job_title)
VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM public.instruments WHERE tag = 'REGISTRY-01') THEN
        RAISE EXCEPTION 'Another owner can see the instrument.';
    END IF;
END $$;
