BEGIN;

ALTER TABLE public.calibration_execution_drafts
  ADD COLUMN carried_personal_evidence boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT carried_draft_requires_workspace_unit CHECK (
    NOT carried_personal_evidence OR workspace_unit_id IS NOT NULL
  );

CREATE FUNCTION workspace_private.draft_reading_evidence(payload jsonb)
RETURNS SETOF jsonb LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT jsonb_build_array(
    point->'reference', point->'phase', point->'cycle', point->'point_index', point->'repetition',
    point->'indicated', point->'indication_origin'
  )
  FROM jsonb_array_elements(payload->'points') AS readings(point)
  WHERE point ? 'indication_origin';
$$;

REVOKE ALL ON FUNCTION workspace_private.draft_reading_evidence(jsonb) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION workspace_private.enforce_unit_draft_evidence()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  prior_reference text := OLD.payload->>'reference_certificate_id';
  next_reference text := NEW.payload->>'reference_certificate_id';
  next_procedure text := NEW.payload->>'procedure_revision_id';
BEGIN
  -- A scope move is already checked by the transfer trigger.
  IF OLD.workspace_unit_id IS NULL THEN
    IF NEW.workspace_unit_id IS NULL AND NEW.carried_personal_evidence THEN
      RAISE EXCEPTION 'unit_draft_personal_evidence_changed' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.carried_personal_evidence IS DISTINCT FROM OLD.carried_personal_evidence THEN
    RAISE EXCEPTION 'unit_draft_personal_evidence_changed' USING ERRCODE = '42501';
  END IF;

  IF NOT OLD.carried_personal_evidence THEN
    IF next_reference IS NOT NULL OR next_procedure IS NOT NULL
      OR NEW.payload->>'reference_exception_reason' IS NOT NULL THEN
      RAISE EXCEPTION 'unit_calibration_requires_manual_documents' USING ERRCODE = '22023';
    END IF;
    IF jsonb_path_exists(NEW.payload, '$.points[*].indication_origin') THEN
      RAISE EXCEPTION 'unit_calibration_requires_manual_readings' USING ERRCODE = '22023';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.instrument_id IS DISTINCT FROM OLD.instrument_id
    OR NEW.payload->>'instrument_id' IS DISTINCT FROM OLD.instrument_id::text
    OR (next_reference IS NOT NULL AND next_reference IS DISTINCT FROM prior_reference)
    OR (next_procedure IS NOT NULL AND next_procedure IS DISTINCT FROM OLD.payload->>'procedure_revision_id')
    OR (next_reference IS NULL AND NEW.payload->>'reference_exception_reason' IS NOT NULL)
    OR EXISTS (
      SELECT evidence FROM workspace_private.draft_reading_evidence(NEW.payload) AS evidence
      EXCEPT ALL
      SELECT evidence FROM workspace_private.draft_reading_evidence(OLD.payload) AS evidence
    ) THEN
    RAISE EXCEPTION 'unit_draft_personal_evidence_changed' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION workspace_private.enforce_unit_draft_evidence() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER enforce_unit_draft_evidence_before
  BEFORE UPDATE OF payload, instrument_id, carried_personal_evidence ON public.calibration_execution_drafts
  FOR EACH ROW EXECUTE FUNCTION workspace_private.enforce_unit_draft_evidence();

DROP TRIGGER require_personal_reading_artifact ON public.device_reading_reviews;
CREATE TRIGGER require_personal_reading_artifact
  BEFORE INSERT OR UPDATE ON public.device_reading_reviews
  FOR EACH ROW EXECUTE FUNCTION workspace_private.require_personal_reading_artifact();

CREATE OR REPLACE FUNCTION workspace_private.bind_calibration_instrument_scope()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  instrument_owner uuid;
  target_unit uuid;
  evidence jsonb;
BEGIN
  IF actor IS NOT NULL AND actor <> NEW.user_id THEN
    RAISE EXCEPTION 'execution_draft_instrument_unavailable' USING ERRCODE = '42501';
  END IF;

  SELECT user_id, workspace_unit_id INTO instrument_owner, target_unit
    FROM public.instruments WHERE id = NEW.instrument_id FOR UPDATE;
  IF NOT FOUND OR (target_unit IS NULL AND instrument_owner <> NEW.user_id)
    OR (actor IS NOT NULL AND NOT public.can_operate_instrument_scope(target_unit)) THEN
    RAISE EXCEPTION 'execution_draft_instrument_unavailable' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' AND (
    OLD.workspace_unit_id IS DISTINCT FROM target_unit OR OLD.user_id IS DISTINCT FROM NEW.user_id
  ) THEN
    RAISE EXCEPTION 'execution_draft_unavailable' USING ERRCODE = '42501';
  END IF;

  IF target_unit IS NOT NULL THEN
    evidence := CASE WHEN TG_TABLE_NAME = 'calibrations' THEN to_jsonb(NEW) ELSE to_jsonb(NEW)->'payload' END;
    IF TG_TABLE_NAME = 'calibration_execution_drafts' THEN
      IF TG_OP = 'UPDATE' AND (to_jsonb(OLD)->>'carried_personal_evidence')::boolean THEN
        -- The payload trigger checks every change to the inherited evidence.
        NEW.workspace_unit_id := target_unit;
        RETURN NEW;
      END IF;
    ELSIF EXISTS (
      SELECT FROM public.calibration_execution_drafts AS draft
      WHERE draft.instrument_id = NEW.instrument_id AND draft.user_id = NEW.user_id
        AND draft.workspace_unit_id = target_unit AND draft.carried_personal_evidence
        AND draft.calibration_id IS NULL
        AND draft.payload->>'reference_certificate_id' IS NOT DISTINCT FROM evidence->>'reference_certificate_id'
        AND draft.payload->>'reference_exception_reason' IS NOT DISTINCT FROM evidence->>'reference_exception_reason'
        AND draft.payload->>'procedure_revision_id' IS NOT DISTINCT FROM evidence->>'procedure_revision_id'
        AND draft.payload->'points' = evidence->'points'
    ) THEN
      -- Unit INSERT is denied by RLS. Only the finalization RPC writes a completed unit record.
      NEW.workspace_unit_id := target_unit;
      RETURN NEW;
    END IF;
    IF evidence->>'reference_certificate_id' IS NOT NULL OR evidence->>'reference_exception_reason' IS NOT NULL
      OR evidence->>'procedure_revision_id' IS NOT NULL THEN
      RAISE EXCEPTION 'unit_calibration_requires_manual_documents' USING ERRCODE = '22023';
    END IF;
    IF jsonb_path_exists(evidence, '$.points[*].indication_origin') THEN
      RAISE EXCEPTION 'unit_calibration_requires_manual_readings' USING ERRCODE = '22023';
    END IF;
  END IF;

  NEW.workspace_unit_id := target_unit;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.transfer_personal_instrument(
  target_instrument uuid, target_unit uuid, include_calibration_records boolean
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  actor_label text;
  instrument public.instruments;
  calibration_count bigint;
  draft_count bigint;
BEGIN
  SELECT NULLIF(btrim(display_name), '') INTO actor_label FROM public.profiles WHERE id = actor FOR SHARE;
  IF actor IS NULL OR NOT public.can_operate_workspace()
    OR NOT workspace_private.can_use_instrument_unit(target_unit, true) THEN
    RAISE EXCEPTION 'instrument_transfer_forbidden' USING ERRCODE = '42501';
  END IF;

  -- Membership revocation takes a conflicting lock on this unit.
  PERFORM FROM public.workspace_units WHERE id = target_unit FOR NO KEY UPDATE;
  IF NOT workspace_private.can_use_instrument_unit(target_unit, true) THEN
    RAISE EXCEPTION 'instrument_transfer_forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO instrument FROM public.instruments
    WHERE id = target_instrument AND user_id = actor FOR UPDATE;
  IF NOT FOUND OR (instrument.workspace_unit_id IS NOT NULL AND instrument.workspace_unit_id <> target_unit) THEN
    RAISE EXCEPTION 'instrument_transfer_unavailable' USING ERRCODE = '42501';
  END IF;
  IF instrument.workspace_unit_id = target_unit THEN
    RETURN;
  END IF;

  -- Import and review can already hold a draft lock. Let the operator retry instead of waiting on that lock.
  PERFORM FROM public.calibration_execution_drafts
    WHERE instrument_id = instrument.id AND user_id = actor AND workspace_unit_id IS NULL
    FOR UPDATE NOWAIT;

  SELECT count(*) INTO calibration_count FROM public.calibrations
    WHERE instrument_id = instrument.id AND user_id = actor AND workspace_unit_id IS NULL;
  SELECT count(*) INTO draft_count FROM public.calibration_execution_drafts
    WHERE instrument_id = instrument.id AND user_id = actor AND workspace_unit_id IS NULL AND calibration_id IS NULL;

  IF include_calibration_records IS DISTINCT FROM true AND (calibration_count > 0 OR draft_count > 0) THEN
    RAISE EXCEPTION 'instrument_transfer_has_calibration_records' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.instrument_events (
    instrument_id, owner_id, actor_id, actor_name, workspace_unit_id, instrument_tag, kind, note
  ) VALUES (
    instrument.id, actor, actor, actor_label, target_unit, instrument.tag, 'transferred',
    format('Calibrações concluídas: %s. Rascunhos em aberto: %s.', calibration_count, draft_count)
  );

  UPDATE public.instruments SET workspace_unit_id = target_unit WHERE id = instrument.id;
  UPDATE public.instrument_events SET workspace_unit_id = target_unit
    WHERE instrument_id = instrument.id AND owner_id = actor AND workspace_unit_id IS NULL;
  UPDATE public.calibrations SET workspace_unit_id = target_unit
    WHERE instrument_id = instrument.id AND user_id = actor AND workspace_unit_id IS NULL;
  UPDATE public.calibration_execution_drafts AS draft
    SET workspace_unit_id = target_unit,
        version = version + 1,
        updated_at = clock_timestamp(),
        carried_personal_evidence = draft.calibration_id IS NULL AND (
        draft.payload->>'reference_certificate_id' IS NOT NULL
        OR draft.payload->>'reference_exception_reason' IS NOT NULL
        OR draft.payload->>'procedure_revision_id' IS NOT NULL
        OR jsonb_path_exists(draft.payload, '$.points[*].indication_origin')
        OR EXISTS (SELECT FROM public.measurement_import_batches AS batch WHERE batch.draft_id = draft.id)
        OR EXISTS (SELECT FROM public.device_reading_reviews AS review
          WHERE review.user_id = draft.user_id AND review.execution_id = draft.id)
        )
    WHERE draft.instrument_id = instrument.id AND draft.user_id = actor AND draft.workspace_unit_id IS NULL;
END;
$$;

COMMIT;
