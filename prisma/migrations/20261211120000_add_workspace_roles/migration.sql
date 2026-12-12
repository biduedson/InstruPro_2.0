BEGIN;

ALTER TABLE public.profiles DROP CONSTRAINT profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('admin', 'user', 'technician', 'reviewer', 'approver', 'auditor', 'viewer'));

-- A restricted account must not be able to reset its own role by deleting its profile.
REVOKE DELETE, TRUNCATE ON public.profiles FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.can_operate_workspace()
RETURNS boolean
LANGUAGE sql STABLE
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND COALESCE(
    (SELECT role IN ('admin', 'user', 'technician') FROM public.profiles WHERE id = auth.uid()),
    true
  );
$$;

REVOKE ALL ON FUNCTION public.can_operate_workspace() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_operate_workspace() TO authenticated;

CREATE FUNCTION public.enforce_workspace_write_role()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- The write guard also runs on mutations made by existing SECURITY DEFINER routines.
  -- Calls without JWT identity use the existing SQL privileges and ownership policies.
  IF auth.uid() IS NOT NULL AND NOT public.can_operate_workspace() THEN
    RAISE EXCEPTION 'workspace_write_forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_workspace_write_role() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  relation text;
BEGIN
  FOREACH relation IN ARRAY ARRAY[
    'instruments', 'instrument_events', 'inventory_import_batches',
    'calibrations', 'calibration_execution_drafts', 'measurement_import_batches',
    'device_reading_reviews', 'reference_standards', 'reference_standard_certificates',
    'reference_certificate_invalidations', 'reference_certificate_pdfs',
    'reference_impact_events', 'calibration_procedures', 'calibration_procedure_revisions'
  ] LOOP
    EXECUTE format('REVOKE TRUNCATE ON public.%I FROM PUBLIC, anon, authenticated', relation);
    EXECUTE format(
      'CREATE TRIGGER enforce_workspace_write_role BEFORE INSERT OR UPDATE OR DELETE ON public.%I
        FOR EACH STATEMENT EXECUTE FUNCTION public.enforce_workspace_write_role()', relation
    );
  END LOOP;
END;
$$;

COMMIT;
