SELECT gen_random_uuid() AS admin_id, gen_random_uuid() AS user_id \gset
INSERT INTO public.profiles (id, role, display_name, job_title) VALUES (:'admin_id', 'admin', 'Perfil de teste', 'Cargo de teste'), (:'user_id', 'user', 'Perfil de teste', 'Cargo de teste');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'admin_id', false) AS auth_id \gset
SELECT set_config('review.date', ((statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date - 1)::text, false) AS review_date \gset

INSERT INTO public.reference_standards (code, description, quantity, unit, range_min, range_max)
VALUES ('REVIEW-01', 'Reference review', 'Pressão', 'bar', 0, 100) RETURNING id AS standard_id \gset
INSERT INTO public.reference_standard_certificates (
  standard_id, issuer, certificate_number, revision, issued_on, valid_until, quantity, unit,
  range_min, range_max, uncertainty, scope, traceability
) VALUES (:'standard_id', 'Lab', 'REVIEW-CERT', 1, :'review_date'::date - 20, :'review_date'::date,
  'Pressão', 'bar', 0, 100, 0, 'Coverage', 'Chain')
RETURNING id AS certificate_id \gset
SELECT set_config('review.certificate_id', :'certificate_id', false) AS certificate_guc \gset

INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
VALUES ('REVIEW-INST', 'Review instrument', 'Test', 'Pressão', 0, 100, 'bar', 1)
RETURNING id AS instrument_id \gset
SELECT set_config('review.instrument_id', :'instrument_id', false) AS instrument_guc \gset

CREATE FUNCTION pg_temp.review_fixture(day date, reason text, expected_error text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO public.calibrations (
    instrument_id, certificate_number, execution_date, technician, standard, traceability, procedure,
    points, reference_certificate_id, reference_exception_reason
  )
  SELECT current_setting('review.instrument_id')::uuid, gen_random_uuid()::text, day, 'Operator',
    'Text', 'Chain', 'Method',
    jsonb_agg(jsonb_build_object('reference', point, 'indicated', point, 'uncertainty', 0,
      'phase', 'As Found', 'cycle', cycle)), current_setting('review.certificate_id')::uuid, reason
  FROM (VALUES (0), (25), (50), (75), (100)) AS points(point)
  CROSS JOIN (VALUES ('Ascendente'), ('Descendente')) AS cycles(cycle);
  IF expected_error IS NOT NULL THEN
    RAISE EXCEPTION 'Expected %', expected_error;
  END IF;
EXCEPTION WHEN invalid_parameter_value OR insufficient_privilege THEN
  IF expected_error IS NULL OR SQLERRM <> expected_error THEN
    RAISE;
  END IF;
END;
$$;

DO $$
DECLARE
  tested_day date := current_setting('review.date')::date;
  cert uuid := current_setting('review.certificate_id')::uuid;
  actor uuid := auth.uid();
BEGIN
  PERFORM pg_temp.review_fixture(tested_day, 'Exception when valid', 'reference_exception_not_applicable');
  PERFORM pg_temp.review_fixture(tested_day + 1, 'Short', 'reference_reason_required');
  PERFORM pg_temp.review_fixture(tested_day, NULL);
  PERFORM pg_temp.review_fixture(tested_day + 1, 'Authorized exception for the review fixture');
  PERFORM public.invalidate_reference_certificate(cert, 'Reference certificate recalled by laboratory');
  PERFORM pg_temp.review_fixture(tested_day, NULL, 'reference_certificate_invalidated');
  PERFORM pg_temp.review_fixture(tested_day + 1, 'Another justification for the fixture', 'reference_certificate_invalidated');

  IF (SELECT count(*) FROM public.calibrations WHERE reference_certificate_id = cert) <> 2
    OR NOT EXISTS (
      SELECT FROM public.calibrations WHERE reference_certificate_id = cert
      AND reference_snapshot->'exception'->>'authorized_by' = actor::text
      AND reference_snapshot->'exception'->>'reason' = 'Authorized exception for the review fixture'
      AND reference_snapshot->'exception'->>'authorized_at' IS NOT NULL
    )
    OR NOT EXISTS (
      SELECT FROM public.reference_certificate_invalidations WHERE certificate_id = cert
        AND invalidated_by = actor AND reason = 'Reference certificate recalled by laboratory'
    ) THEN
    RAISE EXCEPTION 'Exception evidence or affected records were not preserved.';
  END IF;
  IF has_table_privilege('authenticated', 'public.reference_certificate_invalidations', 'INSERT')
     OR has_table_privilege('authenticated', 'public.reference_certificate_invalidations', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.reference_certificate_invalidations', 'DELETE') THEN
    RAISE EXCEPTION 'Invalidation evidence is mutable directly.';
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', :'user_id', false) AS auth_id \gset
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.reference_certificate_invalidations) THEN
    RAISE EXCEPTION 'Invalidations are visible outside their owner.';
  END IF;
  BEGIN
    PERFORM public.invalidate_reference_certificate(current_setting('review.certificate_id')::uuid, 'Non privileged caller test');
    RAISE EXCEPTION 'Non-administrator can invalidate a revision.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
