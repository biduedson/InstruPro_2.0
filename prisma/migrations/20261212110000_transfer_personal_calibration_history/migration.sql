BEGIN;

CREATE FUNCTION workspace_private.enforce_draft_transfer_scope()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.workspace_unit_id IS NOT DISTINCT FROM NEW.workspace_unit_id THEN
    RETURN NEW;
  END IF;

  IF OLD.workspace_unit_id IS NOT NULL OR NEW.workspace_unit_id IS NULL
    OR NEW.id IS DISTINCT FROM OLD.id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.instrument_id IS DISTINCT FROM OLD.instrument_id
    OR NEW.payload IS DISTINCT FROM OLD.payload
    OR NEW.calibration_id IS DISTINCT FROM OLD.calibration_id
    OR NEW.version <> OLD.version + 1
    OR NOT EXISTS (
      SELECT FROM public.instruments AS instrument
      JOIN public.instrument_events AS event
        ON event.instrument_id = instrument.id AND event.workspace_unit_id = instrument.workspace_unit_id
      WHERE instrument.id = OLD.instrument_id AND instrument.user_id = OLD.user_id
        AND instrument.workspace_unit_id = NEW.workspace_unit_id
        AND event.kind = 'transferred' AND event.owner_id = OLD.user_id AND event.actor_id = auth.uid()
    ) THEN
    RAISE EXCEPTION 'execution_draft_unavailable' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION workspace_private.enforce_draft_transfer_scope() FROM PUBLIC, anon, authenticated;

-- Keep normal writes bound to the instrument. Scope-only updates require the transfer event.
DROP TRIGGER apply_calibration_instrument_scope_before ON public.calibration_execution_drafts;
CREATE TRIGGER apply_calibration_instrument_scope_before
  BEFORE INSERT OR UPDATE OF instrument_id, user_id ON public.calibration_execution_drafts
  FOR EACH ROW EXECUTE FUNCTION workspace_private.bind_calibration_instrument_scope();
CREATE TRIGGER enforce_draft_transfer_scope_before
  BEFORE UPDATE OF workspace_unit_id ON public.calibration_execution_drafts
  FOR EACH ROW EXECUTE FUNCTION workspace_private.enforce_draft_transfer_scope();

CREATE FUNCTION public.transfer_personal_instrument(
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

  IF EXISTS (
    SELECT FROM public.calibration_execution_drafts AS draft
    WHERE draft.instrument_id = instrument.id AND draft.user_id = actor
      AND draft.workspace_unit_id IS NULL AND draft.calibration_id IS NULL AND (
        draft.payload->>'reference_certificate_id' IS NOT NULL
        OR draft.payload->>'reference_exception_reason' IS NOT NULL
        OR draft.payload->>'procedure_revision_id' IS NOT NULL
        OR jsonb_path_exists(draft.payload, '$.points[*].indication_origin')
        OR EXISTS (SELECT FROM public.measurement_import_batches AS batch WHERE batch.draft_id = draft.id)
        OR EXISTS (SELECT FROM public.device_reading_reviews AS review
          WHERE review.user_id = draft.user_id AND review.execution_id = draft.id)
      )
  ) THEN
    RAISE EXCEPTION 'instrument_transfer_draft_requires_personal_evidence' USING ERRCODE = '23514';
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
  UPDATE public.calibration_execution_drafts
    SET workspace_unit_id = target_unit, version = version + 1, updated_at = clock_timestamp()
    WHERE instrument_id = instrument.id AND user_id = actor AND workspace_unit_id IS NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.transfer_personal_instrument(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_personal_instrument(uuid, uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.transfer_personal_instrument(target_instrument uuid, target_unit uuid)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT public.transfer_personal_instrument(target_instrument, target_unit, false);
$$;

COMMIT;
