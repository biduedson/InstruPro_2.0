BEGIN;

ALTER TABLE public.instrument_nonconformities
  ADD COLUMN block_cycle_id uuid,
  ADD COLUMN block_restore_status text,
  ADD COLUMN containment text NOT NULL DEFAULT '',
  ADD COLUMN root_cause text NOT NULL DEFAULT '',
  ADD COLUMN corrective_action text NOT NULL DEFAULT '',
  ADD COLUMN preventive_action text NOT NULL DEFAULT '',
  ADD COLUMN treatment_responsible text NOT NULL DEFAULT '',
  ADD COLUMN treatment_due_on date,
  ADD COLUMN treatment_completed_on date,
  ADD COLUMN treatment_evidence text NOT NULL DEFAULT '',
  ADD COLUMN evidence_url text,
  ADD COLUMN treated_by uuid,
  ADD COLUMN treated_at timestamptz,
  ADD COLUMN verification_calibration_id uuid REFERENCES public.calibrations(id),
  ADD COLUMN verification_notes text,
  ADD COLUMN verified_by uuid,
  ADD COLUMN verified_at timestamptz;

WITH first_open_case AS (
  SELECT DISTINCT ON (instrument_id) id, instrument_id, prior_operational_status
  FROM public.instrument_nonconformities WHERE state = 'open'
  ORDER BY instrument_id, opened_at, id
)
UPDATE public.instrument_nonconformities AS item
SET block_cycle_id = first_case.id, block_restore_status = first_case.prior_operational_status
FROM first_open_case AS first_case
WHERE item.instrument_id = first_case.instrument_id AND item.state = 'open';

UPDATE public.instrument_nonconformities
SET block_cycle_id = id, block_restore_status = prior_operational_status
WHERE block_cycle_id IS NULL;
ALTER TABLE public.instrument_nonconformities ALTER COLUMN block_cycle_id SET NOT NULL;

ALTER TABLE public.workspace_audit_events
  DROP CONSTRAINT workspace_audit_events_event_kind_check,
  ADD CONSTRAINT workspace_audit_events_event_kind_check CHECK (event_kind IN (
    'unit_review_policy_changed', 'unit_access_changed', 'instrument_critical_change',
    'calibration_certificate_opened', 'calibration_certificate_print_requested',
    'reference_pdf_download_requested', 'report_export_prepared', 'report_print_requested',
    'reference_certificate_invalidated', 'procedure_published',
    'unit_nonconformity_policy_changed', 'instrument_nonconformity_opened', 'nonconformity_impact_updated',
    'nonconformity_treatment_saved', 'instrument_nonconformity_closed'
  ));

CREATE OR REPLACE FUNCTION workspace_private.open_nonconformity_on_failure()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  prior public.calibrations;
  instrument public.instruments;
  opened_id uuid;
  cycle_key uuid;
  restore_status text;
BEGIN
  IF NEW.review_state <> 'released' OR NEW.result <> 'Reprovado'
    OR (TG_OP = 'UPDATE' AND OLD.review_state = 'released')
    OR NOT EXISTS (SELECT FROM public.workspace_units WHERE id = NEW.workspace_unit_id AND block_failed_calibration) THEN
    RETURN NEW;
  END IF;

  SELECT * INTO STRICT instrument FROM public.instruments WHERE id = NEW.instrument_id FOR UPDATE;
  SELECT * INTO prior FROM public.calibrations
    WHERE instrument_id = NEW.instrument_id AND workspace_unit_id = NEW.workspace_unit_id
      AND review_state = 'released' AND result = 'Aprovado'
      AND (execution_date, created_at, id) < (NEW.execution_date, NEW.created_at, NEW.id)
    ORDER BY execution_date DESC, created_at DESC, id DESC LIMIT 1;

  SELECT block_cycle_id, block_restore_status INTO cycle_key, restore_status
    FROM public.instrument_nonconformities WHERE instrument_id = instrument.id AND state = 'open'
    ORDER BY opened_at, id LIMIT 1;
  IF NOT FOUND THEN
    cycle_key := gen_random_uuid();
    restore_status := instrument.operational_status;
  END IF;

  INSERT INTO public.instrument_nonconformities (
    workspace_unit_id, instrument_id, calibration_id, previous_calibration_id, instrument_tag,
    prior_operational_status, impact_from, impact_until, affected_area, affected_responsible, opened_by,
    block_cycle_id, block_restore_status
  ) VALUES (
    NEW.workspace_unit_id, instrument.id, NEW.id, prior.id, instrument.tag,
    instrument.operational_status, prior.execution_date, NEW.execution_date,
    coalesce(NEW.snapshot->>'area', ''), coalesce(NEW.snapshot->>'responsible', ''), coalesce(auth.uid(), NEW.user_id), cycle_key, restore_status
  ) ON CONFLICT (calibration_id) DO NOTHING RETURNING id INTO opened_id;

  IF opened_id IS NOT NULL THEN
    UPDATE public.instruments SET operational_status = 'Bloqueado'
      WHERE id = instrument.id AND operational_status IS DISTINCT FROM 'Bloqueado';
    PERFORM workspace_private.append_workspace_audit(NEW.workspace_unit_id, 'instrument_nonconformity_opened', opened_id,
      NULL, jsonb_build_object('state', 'open'), jsonb_build_object('instrument_id', instrument.id, 'calibration_id', NEW.id));
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.save_nonconformity_treatment(
  target_case uuid, expected_version integer, treatment jsonb
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item public.instrument_nonconformities;
  item_key text;
  due_on date;
  completed_on date;
  evidence_link text;
  evidence_notes text;
BEGIN
  IF jsonb_typeof(treatment) IS DISTINCT FROM 'object' OR expected_version IS NULL OR expected_version < 1 THEN
    RAISE EXCEPTION 'nonconformity_treatment_invalid' USING ERRCODE = '22023';
  END IF;
  FOR item_key IN SELECT unnest(ARRAY['containment', 'cause', 'corrective', 'preventive', 'responsible']) LOOP
    IF jsonb_typeof(treatment->item_key) IS DISTINCT FROM 'string'
      OR char_length(btrim(treatment->>item_key)) NOT BETWEEN 1 AND 2000
      OR (treatment->>item_key) !~ '[^[:space:]]' THEN
      RAISE EXCEPTION 'nonconformity_treatment_invalid' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF coalesce(treatment->>'due_on', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    OR coalesce(treatment->>'completed_on', '') !~ '^([0-9]{4}-[0-9]{2}-[0-9]{2})?$' THEN
    RAISE EXCEPTION 'nonconformity_treatment_invalid' USING ERRCODE = '22023';
  END IF;
  due_on := (treatment->>'due_on')::date;
  completed_on := nullif(treatment->>'completed_on', '')::date;
  evidence_notes := coalesce(btrim(treatment->>'evidence'), '');
  evidence_link := nullif(btrim(treatment->>'evidence_url'), '');
  IF char_length(evidence_notes) > 2000 OR char_length(evidence_link) > 1000
    OR (evidence_link IS NOT NULL AND evidence_link !~ '^https?://[^[:space:]/]+[^[:space:]]*$')
    OR completed_on > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'nonconformity_treatment_invalid' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO item FROM public.instrument_nonconformities WHERE id = target_case;
  IF NOT FOUND OR NOT workspace_private.can_use_instrument_unit(item.workspace_unit_id, true) THEN
    RAISE EXCEPTION 'nonconformity_treatment_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.workspace_units WHERE id = item.workspace_unit_id FOR NO KEY UPDATE;
  IF NOT workspace_private.can_use_instrument_unit(item.workspace_unit_id, true) THEN
    RAISE EXCEPTION 'nonconformity_treatment_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO item FROM public.instrument_nonconformities WHERE id = target_case FOR UPDATE;
  IF NOT FOUND OR item.state <> 'open' OR item.version <> expected_version THEN
    RAISE EXCEPTION 'nonconformity_treatment_changed' USING ERRCODE = '23514';
  END IF;
  IF completed_on < item.impact_until THEN
    RAISE EXCEPTION 'nonconformity_treatment_invalid' USING ERRCODE = '22023';
  END IF;

  UPDATE public.instrument_nonconformities
    SET containment = btrim(treatment->>'containment'), root_cause = btrim(treatment->>'cause'),
        corrective_action = btrim(treatment->>'corrective'), preventive_action = btrim(treatment->>'preventive'),
        treatment_responsible = btrim(treatment->>'responsible'), treatment_due_on = due_on,
        treatment_completed_on = completed_on, treatment_evidence = evidence_notes, evidence_url = evidence_link,
        treated_by = auth.uid(), treated_at = clock_timestamp(), version = item.version + 1
    WHERE id = item.id;
  PERFORM workspace_private.append_workspace_audit(item.workspace_unit_id, 'nonconformity_treatment_saved', item.id,
    jsonb_build_object('version', item.version), jsonb_build_object('version', item.version + 1), '{}'::jsonb);
END;
$$;

CREATE FUNCTION public.close_instrument_nonconformity(target_case uuid, expected_version integer, verification text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item public.instrument_nonconformities;
  failed public.calibrations;
  retest public.calibrations;
  notes text := btrim(verification);
  restored boolean := false;
BEGIN
  IF expected_version IS NULL OR expected_version < 1 OR notes IS NULL
    OR char_length(notes) NOT BETWEEN 1 AND 2000 OR notes !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'nonconformity_verification_invalid' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO item FROM public.instrument_nonconformities WHERE id = target_case;
  IF NOT FOUND OR NOT workspace_private.manages_unit(item.workspace_unit_id, false) THEN
    RAISE EXCEPTION 'nonconformity_closure_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.workspace_units WHERE id = item.workspace_unit_id FOR NO KEY UPDATE;
  IF NOT workspace_private.manages_unit(item.workspace_unit_id, false) THEN
    RAISE EXCEPTION 'nonconformity_closure_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.instruments WHERE id = item.instrument_id FOR UPDATE;
  SELECT * INTO item FROM public.instrument_nonconformities WHERE id = target_case FOR UPDATE;
  IF NOT FOUND OR item.state <> 'open' OR item.version <> expected_version THEN
    RAISE EXCEPTION 'nonconformity_treatment_changed' USING ERRCODE = '23514';
  END IF;
  IF item.assessed_at IS NULL OR item.treated_at IS NULL OR item.treatment_completed_on IS NULL
    OR (item.treatment_evidence !~ '[^[:space:]]' AND item.evidence_url IS NULL) THEN
    RAISE EXCEPTION 'nonconformity_treatment_incomplete' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO STRICT failed FROM public.calibrations WHERE id = item.calibration_id;
  SELECT * INTO retest FROM public.calibrations
    WHERE instrument_id = item.instrument_id AND workspace_unit_id = item.workspace_unit_id AND review_state = 'released'
    ORDER BY execution_date DESC, created_at DESC, id DESC LIMIT 1;
  IF NOT FOUND OR retest.result <> 'Aprovado' OR retest.execution_date < item.treatment_completed_on
    OR (retest.execution_date, retest.created_at, retest.id) <= (failed.execution_date, failed.created_at, failed.id) THEN
    RAISE EXCEPTION 'nonconformity_approved_retest_required' USING ERRCODE = '23514';
  END IF;
  -- A newer reproof still awaiting review must be decided before releasing the instrument.
  IF EXISTS (
    SELECT FROM public.calibrations AS pending
    WHERE pending.instrument_id = item.instrument_id AND pending.workspace_unit_id = item.workspace_unit_id
      AND pending.result = 'Reprovado' AND pending.review_state IN ('pending_review', 'pending_approval')
      AND (pending.execution_date, pending.created_at, pending.id) > (retest.execution_date, retest.created_at, retest.id)
  ) THEN
    RAISE EXCEPTION 'nonconformity_pending_failure' USING ERRCODE = '23514';
  END IF;

  UPDATE public.instrument_nonconformities
    SET state = 'closed', verification_calibration_id = retest.id, verification_notes = notes,
        verified_by = auth.uid(), verified_at = clock_timestamp(), version = item.version + 1
    WHERE id = item.id;

  IF NOT EXISTS (
    SELECT FROM public.instrument_nonconformities WHERE instrument_id = item.instrument_id AND state = 'open'
  ) THEN
    UPDATE public.instruments SET operational_status = item.block_restore_status WHERE id = item.instrument_id;
    restored := item.block_restore_status IS DISTINCT FROM 'Bloqueado';
  END IF;
  PERFORM workspace_private.append_workspace_audit(item.workspace_unit_id, 'instrument_nonconformity_closed', item.id,
    jsonb_build_object('state', 'open'), jsonb_build_object('state', 'closed'),
    jsonb_build_object('verification_calibration_id', retest.id, 'instrument_unblocked', restored));
  RETURN restored;
END;
$$;

REVOKE ALL ON FUNCTION public.save_nonconformity_treatment(uuid, integer, jsonb),
  public.close_instrument_nonconformity(uuid, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_nonconformity_treatment(uuid, integer, jsonb),
  public.close_instrument_nonconformity(uuid, integer, text) TO authenticated;

COMMIT;
