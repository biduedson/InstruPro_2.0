SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS owner_id \gset
INSERT INTO public.profiles (id, display_name, job_title)
VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;

INSERT INTO public.reference_standards (code, description, quantity, unit, range_min, range_max, uncertainty)
VALUES ('PAD-01', 'Synthetic reference', 'Pressão', 'bar', 0, 100, 0.05)
RETURNING id AS standard_id \gset

INSERT INTO public.reference_standard_certificates (
    standard_id, issuer, certificate_number, revision, issued_on, valid_until,
    quantity, unit, range_min, range_max, uncertainty, scope, results, traceability, document_url
) VALUES
    (:'standard_id', 'Lab', 'REF-01', 1, '2026-01-01', '2026-12-31',
     'Pressão', 'bar', 0, 80, 0.05, 'Pressão estática', 'Resultado original', 'Origem original', NULL),
    (:'standard_id', 'Lab', 'REF-01', 2, '2026-02-01', '2027-01-31',
     'Pressão', 'bar', 0, 85, 0.04, 'Pressão estática', 'Revisão', 'Origem revisada', 'https://example.com/cert.pdf');

UPDATE public.reference_standards SET range_max = 120, status = 'Suspenso' WHERE id = :'standard_id';

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM public.reference_standards WHERE code = 'PAD-01' AND status = 'Suspenso') THEN
        RAISE EXCEPTION 'Owner could not update the reference standard.';
    END IF;
    IF (SELECT count(*) FROM public.reference_standard_certificates WHERE certificate_number = 'REF-01') <> 2
       OR NOT EXISTS (SELECT FROM public.reference_standard_certificates WHERE revision = 1 AND range_max = 80
                      AND traceability = 'Origem original') THEN
        RAISE EXCEPTION 'Certificate revisions did not remain independent.';
    END IF;
    IF has_table_privilege('authenticated', 'public.reference_standard_certificates', 'UPDATE')
       OR has_table_privilege('authenticated', 'public.reference_standard_certificates', 'DELETE') THEN
        RAISE EXCEPTION 'Certificate revisions are not immutable.';
    END IF;
    BEGIN
        INSERT INTO public.reference_standard_certificates (
            standard_id, issuer, certificate_number, revision, issued_on, valid_until,
            quantity, unit, range_min, range_max, uncertainty, scope, traceability
        ) SELECT standard_id, issuer, certificate_number, revision, issued_on, valid_until,
            quantity, unit, range_min, range_max, uncertainty, scope, traceability
          FROM public.reference_standard_certificates WHERE revision = 2;
        RAISE EXCEPTION 'Duplicate revision was accepted.';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
END $$;

SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS other_owner \gset
INSERT INTO public.profiles (id, display_name, job_title)
VALUES (auth.uid(), 'Perfil de teste', 'Cargo de teste') ON CONFLICT (id) DO NOTHING;
DO $$ BEGIN
    IF EXISTS (SELECT FROM public.reference_standards) OR EXISTS (SELECT FROM public.reference_standard_certificates) THEN
        RAISE EXCEPTION 'References are visible outside their owner.';
    END IF;
END $$;
