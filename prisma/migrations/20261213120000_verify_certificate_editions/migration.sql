BEGIN;

CREATE TABLE public.calibration_certificate_verification_links (
  token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  calibration_id uuid NOT NULL,
  revision integer NOT NULL,
  published_by uuid NOT NULL REFERENCES public.profiles(id),
  published_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  revoked_by uuid REFERENCES public.profiles(id),
  revoked_at timestamptz,
  CONSTRAINT certificate_verification_edition_fkey FOREIGN KEY (calibration_id, revision)
    REFERENCES public.calibration_certificate_editions(calibration_id, revision),
  CONSTRAINT certificate_verification_revocation_check CHECK ((revoked_at IS NULL) = (revoked_by IS NULL))
);

CREATE UNIQUE INDEX certificate_verification_active_edition
  ON public.calibration_certificate_verification_links (calibration_id, revision) WHERE revoked_at IS NULL;

ALTER TABLE public.calibration_certificate_verification_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.calibration_certificate_verification_links FROM PUBLIC, anon, authenticated;
GRANT SELECT (token, calibration_id, revision, revoked_at) ON public.calibration_certificate_verification_links TO authenticated;
CREATE POLICY certificate_verification_links_read ON public.calibration_certificate_verification_links FOR SELECT TO authenticated
  USING (revoked_at IS NULL AND EXISTS (SELECT FROM public.calibrations AS calibration
    WHERE calibration.id = calibration_id AND calibration.review_state = 'released'));

CREATE FUNCTION public.set_certificate_verification_link(
  target_certificate uuid, target_unit uuid, target_revision integer, publish_link boolean, expected_token uuid DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item public.calibrations;
  changed_link uuid;
BEGIN
  IF auth.uid() IS NULL OR publish_link IS NULL OR target_revision IS NULL OR target_revision < 1 THEN
    RAISE EXCEPTION 'certificate_verification_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO item FROM public.calibrations WHERE id = target_certificate
    AND workspace_unit_id IS NOT DISTINCT FROM target_unit AND review_state = 'released';
  IF NOT FOUND OR workspace_private.certificate_signer_role(target_unit, item.user_id) IS NULL THEN
    RAISE EXCEPTION 'certificate_verification_forbidden' USING ERRCODE = '42501';
  END IF;
  IF target_unit IS NOT NULL THEN
    PERFORM FROM public.workspace_units WHERE id = target_unit FOR NO KEY UPDATE;
  END IF;
  SELECT * INTO item FROM public.calibrations WHERE id = target_certificate
    AND workspace_unit_id IS NOT DISTINCT FROM target_unit AND review_state = 'released' FOR NO KEY UPDATE;
  IF NOT FOUND OR workspace_private.certificate_signer_role(target_unit, item.user_id) IS NULL THEN
    RAISE EXCEPTION 'certificate_verification_forbidden' USING ERRCODE = '42501';
  END IF;

  IF publish_link THEN
    IF NOT EXISTS (
      SELECT FROM public.calibration_certificate_editions AS edition
      WHERE edition.calibration_id = item.id AND edition.revision = target_revision
        AND encode(sha256(convert_to(edition.payload, 'UTF8')), 'hex') = edition.fingerprint
    ) THEN
      RAISE EXCEPTION 'certificate_verification_edition_invalid' USING ERRCODE = '23514';
    END IF;
    INSERT INTO public.calibration_certificate_verification_links (calibration_id, revision, published_by)
    VALUES (item.id, target_revision, auth.uid())
    ON CONFLICT (calibration_id, revision) WHERE revoked_at IS NULL DO NOTHING
    RETURNING token INTO changed_link;
  ELSE
    UPDATE public.calibration_certificate_verification_links SET revoked_at = clock_timestamp(), revoked_by = auth.uid()
    WHERE calibration_id = item.id AND revision = target_revision AND revoked_at IS NULL AND token = expected_token
    RETURNING token INTO changed_link;
    IF changed_link IS NULL AND EXISTS (
      SELECT FROM public.calibration_certificate_verification_links
      WHERE calibration_id = item.id AND revision = target_revision AND revoked_at IS NULL
    ) THEN
      RAISE EXCEPTION 'certificate_verification_link_changed' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF changed_link IS NOT NULL THEN
    PERFORM workspace_private.append_workspace_audit(target_unit, 'calibration_certificate_verification_changed', item.id,
      jsonb_build_object('published', NOT publish_link), jsonb_build_object('published', publish_link),
      jsonb_build_object('revision', target_revision, 'certificate_number', item.certificate_number));
  END IF;
END;
$$;

CREATE FUNCTION public.verify_calibration_certificate(verification_code uuid)
RETURNS TABLE (certificate_number text, revision integer, signed_on date, fingerprint text, revision_status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT edition.payload::jsonb #>> '{calibration,certificate_number}', edition.revision,
    (edition.signed_at AT TIME ZONE 'America/Sao_Paulo')::date, edition.fingerprint,
    CASE WHEN EXISTS (
      SELECT FROM public.calibration_certificate_editions AS successor
      WHERE successor.calibration_id = edition.calibration_id AND successor.revision > edition.revision
    ) THEN 'substituted' ELSE 'current' END
  FROM public.calibration_certificate_verification_links AS link
  JOIN public.calibration_certificate_editions AS edition USING (calibration_id, revision)
  JOIN public.calibrations AS calibration ON calibration.id = edition.calibration_id
  WHERE link.token = verification_code AND link.revoked_at IS NULL AND calibration.review_state = 'released'
    AND encode(sha256(convert_to(edition.payload, 'UTF8')), 'hex') = edition.fingerprint;
$$;

ALTER TABLE public.workspace_audit_events
  DROP CONSTRAINT workspace_audit_events_event_kind_check,
  ADD CONSTRAINT workspace_audit_events_event_kind_check CHECK (event_kind IN (
    'unit_review_policy_changed', 'unit_access_changed', 'instrument_critical_change',
    'calibration_certificate_opened', 'calibration_certificate_print_requested', 'calibration_certificate_signed',
    'calibration_certificate_verification_changed', 'reference_pdf_download_requested', 'report_export_prepared', 'report_print_requested',
    'reference_certificate_invalidated', 'procedure_published',
    'unit_nonconformity_policy_changed', 'instrument_nonconformity_opened', 'nonconformity_impact_updated',
    'nonconformity_treatment_saved', 'instrument_nonconformity_closed'
  ));

REVOKE ALL ON FUNCTION public.set_certificate_verification_link(uuid, uuid, integer, boolean, uuid),
  public.verify_calibration_certificate(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_certificate_verification_link(uuid, uuid, integer, boolean, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_calibration_certificate(uuid) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
