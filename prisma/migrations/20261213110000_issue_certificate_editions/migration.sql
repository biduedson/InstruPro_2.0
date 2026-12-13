BEGIN;

CREATE SEQUENCE workspace_private.calibration_certificate_sequence AS bigint NO CYCLE;
REVOKE ALL ON SEQUENCE workspace_private.calibration_certificate_sequence FROM PUBLIC, anon, authenticated;

CREATE FUNCTION workspace_private.number_calibration_certificate()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  number_text text := nextval('workspace_private.calibration_certificate_sequence'::regclass)::text;
BEGIN
  NEW.certificate_number := 'IP-' || to_char(NEW.execution_date, 'YYYY') || '-N' ||
    lpad(number_text, greatest(length(number_text), 10), '0');
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION workspace_private.number_calibration_certificate() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER zz_number_calibration_certificate
  BEFORE INSERT ON public.calibrations FOR EACH ROW EXECUTE FUNCTION workspace_private.number_calibration_certificate();

CREATE TABLE public.calibration_certificate_editions (
  calibration_id uuid NOT NULL REFERENCES public.calibrations(id),
  revision integer NOT NULL CHECK (revision > 0),
  signer_id uuid NOT NULL REFERENCES public.profiles(id),
  signed_at timestamptz NOT NULL,
  payload text NOT NULL CHECK (jsonb_typeof(payload::jsonb) = 'object'),
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  PRIMARY KEY (calibration_id, revision)
);

ALTER TABLE public.calibration_certificate_editions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.calibration_certificate_editions FROM PUBLIC, anon, authenticated;
GRANT SELECT (calibration_id, revision, signed_at) ON public.calibration_certificate_editions TO authenticated;
CREATE POLICY certificate_editions_read ON public.calibration_certificate_editions FOR SELECT TO authenticated
  USING (EXISTS (SELECT FROM public.calibrations AS calibration
    WHERE calibration.id = calibration_id AND calibration.review_state = 'released'));

CREATE FUNCTION workspace_private.keep_certificate_editions()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'certificate_edition_immutable' USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER keep_certificate_editions
  BEFORE UPDATE OR DELETE OR TRUNCATE ON public.calibration_certificate_editions
  FOR EACH STATEMENT EXECUTE FUNCTION workspace_private.keep_certificate_editions();

CREATE FUNCTION workspace_private.certificate_signer_role(target_unit uuid, author_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  role_label text;
BEGIN
  IF actor IS NULL THEN RETURN NULL; END IF;
  IF target_unit IS NULL THEN
    IF actor IS DISTINCT FROM author_id THEN RETURN NULL; END IF;
    SELECT profile.role INTO role_label FROM public.profiles AS profile
      WHERE profile.id = actor AND profile.role IN ('admin', 'user', 'technician');
    RETURN role_label;
  END IF;
  IF workspace_private.manages_unit(target_unit, true) THEN RETURN 'organization_owner'; END IF;
  SELECT 'unit_' || member.role INTO role_label FROM public.workspace_unit_members AS member
    WHERE member.unit_id = target_unit AND member.account_id = actor AND member.accepted_at IS NOT NULL
      AND member.role IN ('admin', 'approver');
  RETURN role_label;
END;
$$;

CREATE FUNCTION public.sign_calibration_certificate(
  target_certificate uuid, target_unit uuid, expected_revision integer, correction_reason text,
  edition_note text, confirmed boolean
)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item public.calibrations;
  previous public.calibration_certificate_editions;
  actor uuid := auth.uid();
  signed_role text;
  signed_name text;
  signed_at timestamptz;
  revision_no integer;
  manifest text;
  fingerprint text;
  reason text := btrim(coalesce(correction_reason, ''));
  note text := btrim(coalesce(edition_note, ''));
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'certificate_signature_forbidden' USING ERRCODE = '42501'; END IF;
  IF expected_revision IS NULL OR expected_revision < 0 OR confirmed IS DISTINCT FROM true
    OR char_length(reason) > 1000 OR char_length(note) > 2000
    OR (expected_revision > 0 AND reason !~ '[^[:space:]]') THEN
    RAISE EXCEPTION 'certificate_signature_invalid' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO item FROM public.calibrations WHERE id = target_certificate
    AND workspace_unit_id IS NOT DISTINCT FROM target_unit AND review_state = 'released';
  IF NOT FOUND OR workspace_private.certificate_signer_role(target_unit, item.user_id) IS NULL THEN
    RAISE EXCEPTION 'certificate_signature_forbidden' USING ERRCODE = '42501';
  END IF;
  IF target_unit IS NOT NULL THEN
    PERFORM FROM public.workspace_units WHERE id = target_unit FOR NO KEY UPDATE;
  END IF;
  SELECT * INTO item FROM public.calibrations WHERE id = target_certificate
    AND workspace_unit_id IS NOT DISTINCT FROM target_unit AND review_state = 'released' FOR NO KEY UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'certificate_signature_forbidden' USING ERRCODE = '42501'; END IF;
  signed_role := workspace_private.certificate_signer_role(target_unit, item.user_id);
  IF signed_role IS NULL THEN RAISE EXCEPTION 'certificate_signature_forbidden' USING ERRCODE = '42501'; END IF;
  SELECT coalesce(nullif(btrim(profile.display_name), ''), profile.id::text) INTO STRICT signed_name
    FROM public.profiles AS profile WHERE profile.id = actor;

  SELECT * INTO previous FROM public.calibration_certificate_editions WHERE calibration_id = item.id
    ORDER BY revision DESC LIMIT 1;
  IF coalesce(previous.revision, 0) <> expected_revision THEN
    RAISE EXCEPTION 'certificate_revision_changed' USING ERRCODE = '23514';
  END IF;
  IF previous.revision IS NOT NULL AND encode(sha256(convert_to(previous.payload, 'UTF8')), 'hex') <> previous.fingerprint THEN
    RAISE EXCEPTION 'certificate_integrity_failed' USING ERRCODE = '23514';
  END IF;

  revision_no := expected_revision + 1;
  signed_at := clock_timestamp();
  -- Store the exact serialized bytes that were attested, independent of later rendering.
  manifest := jsonb_build_object(
    'version', 1, 'revision', revision_no, 'previous_fingerprint', previous.fingerprint,
    'calibration', to_jsonb(item), 'decision_rule', 'guarded_error_span_v1',
    'reason', reason, 'note', note, 'signed_at', signed_at, 'signer_id', actor,
    'signer_name', signed_name, 'signer_role', signed_role
  )::text;
  fingerprint := encode(sha256(convert_to(manifest, 'UTF8')), 'hex');

  INSERT INTO public.calibration_certificate_editions (calibration_id, revision, signer_id, signed_at, payload, fingerprint)
  VALUES (item.id, revision_no, actor, signed_at, manifest, fingerprint);
  PERFORM workspace_private.append_workspace_audit(target_unit, 'calibration_certificate_signed', item.id,
    CASE WHEN expected_revision > 0 THEN jsonb_build_object('revision', expected_revision) END,
    jsonb_build_object('revision', revision_no),
    jsonb_build_object('certificate_number', item.certificate_number, 'fingerprint', fingerprint));
  RETURN revision_no;
END;
$$;

CREATE FUNCTION public.access_calibration_certificate_edition(target_certificate uuid, target_unit uuid, target_revision integer, access_kind text)
RETURNS TABLE (payload jsonb, fingerprint text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  document public.calibration_certificate_editions;
BEGIN
  IF actor IS NULL OR access_kind IS NULL OR access_kind NOT IN ('open', 'print') THEN
    RAISE EXCEPTION 'workspace_audit_access_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT edition.* INTO document FROM public.calibration_certificate_editions AS edition
    JOIN public.calibrations AS calibration ON calibration.id = edition.calibration_id
    WHERE edition.calibration_id = target_certificate AND edition.revision = target_revision
      AND calibration.review_state = 'released' AND calibration.workspace_unit_id IS NOT DISTINCT FROM target_unit
      AND ((target_unit IS NULL AND calibration.user_id = actor)
        OR (target_unit IS NOT NULL AND workspace_private.can_use_instrument_unit(target_unit, false)));
  IF NOT FOUND THEN RETURN; END IF;
  IF encode(sha256(convert_to(document.payload, 'UTF8')), 'hex') <> document.fingerprint THEN
    RAISE EXCEPTION 'certificate_integrity_failed' USING ERRCODE = '23514';
  END IF;

  PERFORM workspace_private.append_workspace_audit(target_unit,
    CASE access_kind WHEN 'open' THEN 'calibration_certificate_opened' ELSE 'calibration_certificate_print_requested' END,
    target_certificate, NULL, NULL, jsonb_build_object('revision', target_revision,
      'certificate_number', document.payload::jsonb #>> '{calibration,certificate_number}', 'fingerprint', document.fingerprint));
  RETURN QUERY SELECT document.payload::jsonb, document.fingerprint;
END;
$$;

ALTER TABLE public.workspace_audit_events
  DROP CONSTRAINT workspace_audit_events_event_kind_check,
  ADD CONSTRAINT workspace_audit_events_event_kind_check CHECK (event_kind IN (
    'unit_review_policy_changed', 'unit_access_changed', 'instrument_critical_change',
    'calibration_certificate_opened', 'calibration_certificate_print_requested', 'calibration_certificate_signed',
    'reference_pdf_download_requested', 'report_export_prepared', 'report_print_requested',
    'reference_certificate_invalidated', 'procedure_published',
    'unit_nonconformity_policy_changed', 'instrument_nonconformity_opened', 'nonconformity_impact_updated',
    'nonconformity_treatment_saved', 'instrument_nonconformity_closed'
  ));

REVOKE ALL ON FUNCTION workspace_private.keep_certificate_editions(), workspace_private.certificate_signer_role(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sign_calibration_certificate(uuid, uuid, integer, text, text, boolean),
  public.access_calibration_certificate_edition(uuid, uuid, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sign_calibration_certificate(uuid, uuid, integer, text, text, boolean),
  public.access_calibration_certificate_edition(uuid, uuid, integer, text) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
