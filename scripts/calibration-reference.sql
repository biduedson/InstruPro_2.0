SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS actor \gset
INSERT INTO public.profiles (id, display_name, job_title)
VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;
SELECT ((statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date - 1)::text AS tested_date \gset

INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
VALUES ('REF-LINK-01', 'Link test', 'Test', 'Pressão', 0, 100, 'bar', 1)
RETURNING id AS instrument_id \gset
SELECT set_config('reference_test.instrument', :'instrument_id', false) AS instrument_guc \gset
SELECT set_config('reference_test.date', :'tested_date', false) AS date_guc \gset

INSERT INTO public.reference_standards (code, description, quantity, unit, range_min, range_max)
VALUES ('PAD-LINK', 'Standard snapshot', 'Pressão', 'bar', 0, 120)
RETURNING id AS standard_id \gset

INSERT INTO public.reference_standard_certificates (
  standard_id, issuer, certificate_number, revision, issued_on, valid_until, quantity, unit,
  range_min, range_max, uncertainty, scope, traceability
)
SELECT :'standard_id', 'Lab', certificate_number, 2, :'tested_date'::date - 1, :'tested_date',
  'Pressão', unit, 0, range_max, 0.05, 'Static pressure', 'Original chain'
FROM (VALUES ('MATCH', 'bar', 100), ('UNIT', 'kPa', 100), ('RANGE', 'bar', 80)) AS candidates(certificate_number, unit, range_max);

CREATE FUNCTION pg_temp.submit_reference_test(revision_id uuid, day date, expected_error text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO public.calibrations (
    instrument_id, certificate_number, execution_date, technician, standard, traceability,
    procedure, points, reference_certificate_id, reference_snapshot
  ) SELECT current_setting('reference_test.instrument')::uuid, gen_random_uuid()::text,
    day, 'Operator', 'Free text', 'Manual chain', 'Test method',
    jsonb_agg(jsonb_build_object('reference', point, 'indicated', point, 'uncertainty', 0,
      'phase', 'As Found', 'cycle', cycle)), revision_id, '{"forged":true}'::jsonb
  FROM (VALUES (0), (25), (50), (75), (100)) AS points(point)
  CROSS JOIN (VALUES ('Ascendente'), ('Descendente')) AS cycles(cycle);
  IF expected_error IS NOT NULL THEN
    RAISE EXCEPTION 'Reference validation should have rejected %.', expected_error;
  END IF;
EXCEPTION WHEN invalid_parameter_value THEN
  IF expected_error IS NULL OR SQLERRM <> expected_error THEN
    RAISE;
  END IF;
END;
$$;

DO $$
DECLARE
  reference_id UUID := (SELECT id FROM public.reference_standard_certificates WHERE certificate_number = 'MATCH');
  tested_date DATE := current_setting('reference_test.date')::date;
  linked public.calibrations;
BEGIN
  PERFORM pg_temp.submit_reference_test(reference_id, tested_date + 1, 'reference_certificate_outside_validity');
  PERFORM pg_temp.submit_reference_test(reference_id, tested_date - 2, 'reference_certificate_outside_validity');
  PERFORM pg_temp.submit_reference_test((SELECT id FROM public.reference_standard_certificates WHERE certificate_number = 'UNIT'),
    tested_date, 'reference_certificate_incompatible_measurement');
  PERFORM pg_temp.submit_reference_test((SELECT id FROM public.reference_standard_certificates WHERE certificate_number = 'RANGE'),
    tested_date, 'reference_certificate_outside_range');

  IF EXISTS (SELECT FROM public.instruments WHERE tag = 'REF-LINK-01' AND last_calibration IS NOT NULL) THEN
    RAISE EXCEPTION 'Rejected reference changed the instrument.';
  END IF;

  PERFORM pg_temp.submit_reference_test(reference_id, tested_date);
  PERFORM pg_temp.submit_reference_test(reference_id, tested_date - 1);

  UPDATE public.reference_standards SET code = 'MOVED-PAD', status = 'Suspenso' WHERE code = 'PAD-LINK';
  PERFORM pg_temp.submit_reference_test(reference_id, tested_date, 'reference_standard_inactive');
  PERFORM pg_temp.submit_reference_test(NULL, tested_date);

  SELECT * INTO linked FROM public.calibrations
    WHERE reference_certificate_id = reference_id AND execution_date = tested_date;
  IF linked.reference_snapshot->>'standard_code' IS DISTINCT FROM 'PAD-LINK'
     OR linked.reference_snapshot->>'certificate_number' IS DISTINCT FROM 'MATCH'
     OR linked.reference_snapshot->>'revision' IS DISTINCT FROM '2'
     OR linked.reference_snapshot ? 'forged'
     OR linked.standard IS DISTINCT FROM 'PAD-LINK · MATCH · rev. 2 (Lab)'
     OR linked.traceability IS DISTINCT FROM 'Original chain' THEN
    RAISE EXCEPTION 'Linked revision was not persisted independently.';
  END IF;
  IF NOT EXISTS (
    SELECT FROM public.calibrations WHERE instrument_id = current_setting('reference_test.instrument')::uuid
      AND reference_certificate_id IS NULL AND reference_snapshot IS NULL
      AND standard = 'Free text' AND traceability = 'Manual chain'
  ) THEN
    RAISE EXCEPTION 'Manual calibration no longer preserves manual inputs.';
  END IF;
END $$;
