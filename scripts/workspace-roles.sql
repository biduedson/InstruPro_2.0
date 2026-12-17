BEGIN;

CREATE TEMP TABLE workspace_role_fixtures (role text PRIMARY KEY, id uuid DEFAULT gen_random_uuid());
INSERT INTO workspace_role_fixtures (role)
VALUES ('admin'), ('user'), ('technician'), ('reviewer'), ('approver'), ('auditor'), ('viewer');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, role, 'Perfil de teste', 'Cargo de teste' FROM workspace_role_fixtures;
GRANT SELECT ON workspace_role_fixtures TO authenticated;

INSERT INTO public.reference_standards (user_id, code, description, quantity, unit, range_min, range_max)
SELECT id, role, 'Synthetic reference', 'Pressão', 'bar', 0, 100 FROM workspace_role_fixtures;

INSERT INTO public.reference_standard_certificates (
  user_id, standard_id, issuer, certificate_number, issued_on, valid_until, quantity, unit,
  range_min, range_max, uncertainty, scope, traceability
)
SELECT user_id, id, 'Lab', 'PDF-01', '2026-01-01', '2027-01-01', 'Pressão', 'bar', 0, 100, 0, 'Pressure', 'Chain'
FROM public.reference_standards WHERE user_id IN (SELECT id FROM workspace_role_fixtures);

INSERT INTO public.reference_certificate_pdfs (user_id, certificate_id, content)
SELECT user_id, id, convert_to(E'%PDF-1.7\nfixture', 'UTF8') FROM public.reference_standard_certificates
WHERE user_id IN (SELECT id FROM workspace_role_fixtures) AND user_id <> (SELECT id FROM workspace_role_fixtures WHERE role = 'technician');

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  account record;
  allowed boolean;
  attachment_count integer;
  reference_id uuid;
  changed integer;
BEGIN
  FOR account IN SELECT * FROM workspace_role_fixtures LOOP
    PERFORM set_config('request.jwt.claim.sub', account.id::text, true);
    allowed := account.role IN ('admin', 'user', 'technician');
    IF public.can_operate_workspace() IS DISTINCT FROM allowed THEN
      RAISE EXCEPTION 'Incorrect write permission for %', account.role;
    END IF;

    SELECT count(*) INTO attachment_count FROM public.reference_certificate_pdfs;
    IF attachment_count <> (CASE WHEN account.role = 'technician' THEN 0 ELSE 1 END) THEN
      RAISE EXCEPTION 'Incorrect PDF visibility for %', account.role;
    END IF;
    SELECT id INTO STRICT reference_id FROM public.reference_standard_certificates WHERE user_id = account.id;

    BEGIN
      UPDATE public.profiles SET role = 'admin' WHERE id = account.id;
      RAISE EXCEPTION 'Authenticated profile role update was accepted for %', account.role;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      DELETE FROM public.profiles WHERE id = account.id;
      RAISE EXCEPTION 'Authenticated profile deletion was accepted for %', account.role;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    UPDATE public.profiles SET display_name = 'Fixture' WHERE id = account.id;
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> 1 THEN
      RAISE EXCEPTION 'Profile editing was denied for %', account.role;
    END IF;

    BEGIN
      INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
      VALUES ('ROLE-01', 'Synthetic instrument', 'Fixture', 'Pressão', 0, 100, 'bar', 1);
      IF NOT allowed THEN RAISE EXCEPTION 'Instrument creation was accepted for %', account.role; END IF;
    EXCEPTION WHEN insufficient_privilege THEN
      IF allowed OR SQLERRM <> 'workspace_write_forbidden' THEN RAISE; END IF;
    END;

    BEGIN
      PERFORM public.create_calibration_procedure('ROLE-01', 'Synthetic procedure');
      IF NOT allowed THEN RAISE EXCEPTION 'Procedure creation was accepted for %', account.role; END IF;
    EXCEPTION WHEN insufficient_privilege THEN
      IF allowed OR SQLERRM <> 'workspace_write_forbidden' THEN RAISE; END IF;
    END;

    IF account.role = 'technician' OR NOT allowed THEN
      BEGIN
        INSERT INTO public.reference_certificate_pdfs (certificate_id, content)
        VALUES (reference_id, convert_to(E'%PDF-1.7\nfixture', 'UTF8'));
        IF NOT allowed THEN RAISE EXCEPTION 'PDF upload was accepted for %', account.role; END IF;
      EXCEPTION WHEN insufficient_privilege THEN
        IF allowed OR SQLERRM <> 'workspace_write_forbidden' THEN RAISE; END IF;
      END;
    END IF;
  END LOOP;
END;
$$;

ROLLBACK;
