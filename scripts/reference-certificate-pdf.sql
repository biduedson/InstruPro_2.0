SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS test_owner \gset
INSERT INTO public.profiles (id, display_name, job_title)
VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.reference_standards (code, description, quantity, unit, range_min, range_max)
VALUES ('PDF-SPEC', 'Reference PDF', 'Pressão', 'bar', 0, 100) RETURNING id AS standard_id \gset

INSERT INTO public.reference_standard_certificates (
  standard_id, issuer, certificate_number, issued_on, valid_until, quantity, unit,
  range_min, range_max, uncertainty, scope, traceability
) VALUES (:'standard_id', 'Lab', 'PDF-01', '2026-01-01', '2027-01-01', 'Pressão', 'bar',
  0, 100, 0, 'Pressure', 'Chain') RETURNING id AS certificate_id \gset
SELECT set_config('pdf_test.certificate_id', :'certificate_id', false) AS fixture_id \gset
INSERT INTO public.reference_certificate_pdfs (certificate_id, content)
VALUES (:'certificate_id', convert_to(E'%PDF-1.7\nfixture', 'UTF8'));

DO $$
DECLARE
  cert uuid := current_setting('pdf_test.certificate_id')::uuid;
BEGIN
  IF (SELECT content FROM public.reference_certificate_pdfs WHERE certificate_id = cert) IS DISTINCT FROM
    convert_to(E'%PDF-1.7\nfixture', 'UTF8') THEN
    RAISE EXCEPTION 'Original PDF bytes did not survive persistence.';
  END IF;
  BEGIN
    INSERT INTO public.reference_certificate_pdfs (certificate_id, content)
    VALUES (cert, convert_to('invalid file type', 'UTF8'));
    RAISE EXCEPTION 'Invalid PDF was accepted.';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public.reference_certificate_pdfs (certificate_id, content)
    VALUES (cert, convert_to('%PDF-' || repeat('a', 5242880), 'UTF8'));
    RAISE EXCEPTION 'Oversized PDF was accepted.';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO public.reference_certificate_pdfs (certificate_id, content)
    VALUES (cert, convert_to('%PDF-1.7 duplicate', 'UTF8'));
    RAISE EXCEPTION 'Attachment was replaced.';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  IF has_table_privilege('authenticated', 'public.reference_certificate_pdfs', 'UPDATE')
    OR has_table_privilege('authenticated', 'public.reference_certificate_pdfs', 'DELETE') THEN
    RAISE EXCEPTION 'Stored PDFs are mutable.';
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS other_owner \gset
INSERT INTO public.profiles (id, display_name, job_title)
VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;
DO $$ BEGIN
  IF EXISTS (SELECT FROM public.reference_certificate_pdfs) THEN
    RAISE EXCEPTION 'Attachment visible outside its account.';
  END IF;
END $$;
