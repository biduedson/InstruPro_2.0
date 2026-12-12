SELECT c.id AS calibration_id, c.reference_certificate_id AS certificate_id, c.user_id AS actor, c.result AS original_result
FROM public.calibrations AS c
JOIN public.reference_standard_certificates AS r ON r.id = c.reference_certificate_id
WHERE r.certificate_number = 'REVIEW-CERT' AND c.reference_exception_reason IS NULL \gset

SELECT set_config('impact_test.calibration', :'calibration_id', false) AS calibration_key \gset
SELECT set_config('impact_test.certificate', :'certificate_id', false) AS certificate_key \gset
SELECT set_config('impact_test.original_result', :'original_result', false) AS result_key \gset

UPDATE public.profiles SET role = 'user' WHERE id = :'actor';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'actor', false) AS actor_key \gset
SELECT public.record_reference_impact(:'certificate_id', :'calibration_id', 'Em análise',
  'Metrology team', 'Review the evidence and compare the measured range.', 'https://example.com/review');

DO $$
BEGIN
  BEGIN
    PERFORM public.record_reference_impact(current_setting('impact_test.certificate')::uuid,
      current_setting('impact_test.calibration')::uuid, 'Sem impacto', 'Metrology team', 'Review completed without impact.');
    RAISE EXCEPTION 'A regular account closed the review.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF has_table_privilege('authenticated', 'public.reference_impact_events', 'UPDATE')
    OR has_table_privilege('authenticated', 'public.reference_impact_events', 'INSERT')
    OR has_table_privilege('authenticated', 'public.reference_impact_events', 'DELETE') THEN
    RAISE EXCEPTION 'Impact history can be changed directly.';
  END IF;
END $$;

RESET ROLE;
UPDATE public.profiles SET role = 'admin' WHERE id = :'actor';
SET ROLE authenticated;
SELECT public.record_reference_impact(:'certificate_id', :'calibration_id', 'Recalibração necessária',
  'Metrology lead', 'Repeat the calibration with a current reference.');
SELECT public.record_reference_impact(:'certificate_id', :'calibration_id', 'Recalibração necessária',
  'Metrology lead', 'Repeat the calibration with a current reference.');

DO $$
DECLARE
  calibration uuid := current_setting('impact_test.calibration')::uuid;
BEGIN
  IF (SELECT count(*) FROM public.reference_impact_events WHERE calibration_id = calibration) <> 2
    OR NOT EXISTS (SELECT FROM public.reference_impact_events WHERE calibration_id = calibration
      AND responsible = 'Metrology team' AND evidence_url = 'https://example.com/review' AND recorded_by = auth.uid())
    OR NOT EXISTS (SELECT FROM public.reference_impact_events WHERE calibration_id = calibration
      AND responsible = 'Metrology lead' AND outcome = 'Recalibração necessária') THEN
    RAISE EXCEPTION 'Impact history or retried decision is inconsistent.';
  END IF;
  IF (SELECT result FROM public.calibrations WHERE id = calibration) IS DISTINCT FROM
      current_setting('impact_test.original_result') THEN
    RAISE EXCEPTION 'Historical calibration result was modified.';
  END IF;
  BEGIN
    PERFORM public.record_reference_impact(current_setting('impact_test.certificate')::uuid,
      calibration, 'Em análise', 'Metrology lead', 'Implicit reopening of the closed review.');
    RAISE EXCEPTION 'Closed review was reopened.';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM <> 'impact_review_closed' THEN RAISE; END IF;
  END;
END $$;

SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS other_owner \gset
DO $$ BEGIN
  IF EXISTS (SELECT FROM public.reference_impact_events) THEN
    RAISE EXCEPTION 'Impact history is exposed across accounts.';
  END IF;
END $$;
