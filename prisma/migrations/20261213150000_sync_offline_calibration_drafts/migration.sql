CREATE TABLE workspace_private.calibration_offline_receipts (
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  operation_id uuid NOT NULL,
  fingerprint bytea NOT NULL,
  saved_version integer NOT NULL,
  PRIMARY KEY (actor_id, operation_id)
);

ALTER TABLE workspace_private.calibration_offline_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON workspace_private.calibration_offline_receipts FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.sync_offline_calibration_draft(
  expected_actor uuid, operation_id uuid, target_draft uuid,
  expected_version integer, draft_payload jsonb
)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  inst public.instruments;
  stored public.calibration_execution_drafts;
  fingerprint bytea;
  receipt workspace_private.calibration_offline_receipts;
  execution_day date := NULLIF(draft_payload->>'execution_date', '')::date;
  reference_id uuid := (draft_payload->>'reference_certificate_id')::uuid;
  selected_revision_id uuid := (draft_payload->>'procedure_revision_id')::uuid;
  certificate public.reference_standard_certificates;
  standard public.reference_standards;
  revision public.calibration_procedure_revisions;
  reason text := NULLIF(btrim(draft_payload->>'reference_exception_reason'), '');
BEGIN
  IF actor IS NULL OR actor IS DISTINCT FROM expected_actor THEN
    RAISE EXCEPTION 'execution_draft_auth_required';
  END IF;
  IF operation_id IS NULL OR target_draft IS NULL
    OR jsonb_typeof(draft_payload) IS DISTINCT FROM 'object'
    OR pg_column_size(draft_payload) > 131072 THEN
    RAISE EXCEPTION 'execution_draft_invalid';
  END IF;

  SELECT * INTO inst FROM public.instruments
    WHERE id = (draft_payload->>'instrument_id')::uuid AND (
      (workspace_unit_id IS NULL AND user_id = actor) OR
      workspace_private.can_use_instrument_unit(workspace_unit_id, true)
    ) FOR UPDATE;
  IF NOT FOUND OR NOT public.can_operate_instrument_scope(inst.workspace_unit_id) THEN
    RAISE EXCEPTION 'execution_draft_instrument_unavailable';
  END IF;
  IF draft_payload->>'workspace_unit_id' IS DISTINCT FROM inst.workspace_unit_id::text THEN
    RAISE EXCEPTION 'execution_draft_scope_changed';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(actor::text || operation_id::text, 0));
  fingerprint := sha256(convert_to(jsonb_build_array(target_draft, expected_version, draft_payload)::text, 'UTF8'));
  SELECT r.* INTO receipt
    FROM workspace_private.calibration_offline_receipts r
    WHERE r.actor_id = actor AND r.operation_id = sync_offline_calibration_draft.operation_id;
  IF FOUND THEN
    IF receipt.fingerprint IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'offline_operation_mismatch'; END IF;
    RETURN receipt.saved_version;
  END IF;

  SELECT * INTO stored FROM public.calibration_execution_drafts
    WHERE id = target_draft AND user_id = actor FOR UPDATE;
  IF FOUND THEN
    IF stored.workspace_unit_id IS DISTINCT FROM inst.workspace_unit_id
      OR stored.instrument_id <> inst.id OR stored.carried_personal_evidence THEN
      RAISE EXCEPTION 'offline_draft_requires_online_review';
    END IF;
    IF stored.calibration_id IS NOT NULL THEN RAISE EXCEPTION 'execution_draft_completed'; END IF;
    IF stored.version IS DISTINCT FROM expected_version THEN RAISE EXCEPTION 'execution_draft_conflict'; END IF;
  ELSIF expected_version IS NOT NULL THEN
    RAISE EXCEPTION 'execution_draft_unavailable';
  END IF;

  IF inst.workspace_unit_id IS NOT NULL AND (reference_id IS NOT NULL OR selected_revision_id IS NOT NULL) THEN
    RAISE EXCEPTION 'unit_calibration_requires_manual_documents';
  END IF;

  IF reference_id IS NOT NULL THEN
    SELECT * INTO certificate FROM public.reference_standard_certificates
      WHERE id = reference_id AND user_id = actor FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'reference_certificate_unavailable'; END IF;
    SELECT * INTO standard FROM public.reference_standards
      WHERE id = certificate.standard_id AND user_id = actor FOR SHARE;
    IF NOT FOUND OR standard.status <> 'Ativo' THEN RAISE EXCEPTION 'reference_standard_inactive'; END IF;
    IF EXISTS (SELECT FROM public.reference_certificate_invalidations WHERE certificate_id = reference_id) THEN
      RAISE EXCEPTION 'reference_certificate_invalidated';
    END IF;
    IF execution_day IS NULL OR execution_day < certificate.issued_on THEN
      RAISE EXCEPTION 'reference_certificate_outside_validity';
    ELSIF execution_day > certificate.valid_until THEN
      IF reason IS NULL THEN RAISE EXCEPTION 'reference_certificate_outside_validity'; END IF;
      PERFORM FROM public.profiles WHERE id = actor AND role = 'admin' FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'reference_authorization_required'; END IF;
      IF char_length(reason) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'reference_reason_required'; END IF;
    ELSIF reason IS NOT NULL THEN
      RAISE EXCEPTION 'reference_exception_not_applicable';
    END IF;
    IF certificate.quantity <> inst.variable OR standard.quantity <> inst.variable
      OR btrim(certificate.unit) <> btrim(inst.unit) OR btrim(standard.unit) <> btrim(inst.unit) THEN
      RAISE EXCEPTION 'reference_certificate_incompatible_measurement';
    END IF;
    IF inst.range_min < greatest(certificate.range_min, standard.range_min)
      OR inst.range_max > least(certificate.range_max, standard.range_max) THEN
      RAISE EXCEPTION 'reference_certificate_outside_range';
    END IF;
  ELSIF reason IS NOT NULL THEN
    RAISE EXCEPTION 'reference_exception_not_applicable';
  END IF;

  IF selected_revision_id IS NOT NULL THEN
    SELECT * INTO revision FROM public.calibration_procedure_revisions
      WHERE id = selected_revision_id AND user_id = actor AND published_at IS NOT NULL
        AND measurement_plan IS NOT NULL FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'procedure_revision_unavailable'; END IF;
    IF revision.quantity IS DISTINCT FROM inst.variable
      OR btrim(revision.unit) IS DISTINCT FROM btrim(inst.unit)
      OR revision.range_min IS NULL OR revision.range_min > inst.range_min
      OR revision.range_max IS NULL OR revision.range_max < inst.range_max THEN
      RAISE EXCEPTION 'procedure_revision_incompatible';
    END IF;
  END IF;

  stored := public.save_calibration_execution_draft(target_draft, expected_version, draft_payload);
  INSERT INTO workspace_private.calibration_offline_receipts (actor_id, operation_id, fingerprint, saved_version)
    VALUES (actor, operation_id, fingerprint, stored.version);
  RETURN stored.version;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_offline_calibration_draft(uuid, uuid, uuid, integer, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_offline_calibration_draft(uuid, uuid, uuid, integer, jsonb) TO authenticated;
