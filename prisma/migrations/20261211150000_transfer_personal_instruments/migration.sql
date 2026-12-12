BEGIN;

ALTER TABLE public.instrument_events DROP CONSTRAINT instrument_events_kind_check;
ALTER TABLE public.instrument_events ADD CONSTRAINT instrument_events_kind_check CHECK (
  kind IN ('created', 'moved', 'replaced', 'range_changed', 'state_changed', 'maintenance', 'updated', 'deleted', 'transferred')
);

CREATE UNIQUE INDEX instrument_events_one_personal_transfer
  ON public.instrument_events (instrument_id) WHERE kind = 'transferred';

CREATE OR REPLACE FUNCTION workspace_private.enforce_instrument_write_scope()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  intended_unit uuid;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.user_id IS DISTINCT FROM NEW.user_id THEN
      RAISE EXCEPTION 'instrument_scope_immutable' USING ERRCODE = '42501';
    END IF;
    IF OLD.workspace_unit_id IS DISTINCT FROM NEW.workspace_unit_id AND (
      OLD.workspace_unit_id IS NOT NULL OR NEW.workspace_unit_id IS NULL OR NOT EXISTS (
        SELECT FROM public.instrument_events
        WHERE instrument_id = OLD.id AND kind = 'transferred' AND workspace_unit_id = NEW.workspace_unit_id
          AND owner_id = OLD.user_id AND actor_id = auth.uid()
      )
    ) THEN
      RAISE EXCEPTION 'instrument_scope_immutable' USING ERRCODE = '42501';
    END IF;
  END IF;
  intended_unit := CASE WHEN TG_OP = 'DELETE' THEN OLD.workspace_unit_id ELSE NEW.workspace_unit_id END;
  IF auth.uid() IS NOT NULL AND NOT public.can_operate_instrument_scope(intended_unit) THEN
    RAISE EXCEPTION 'workspace_write_forbidden' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION workspace_private.check_personal_instrument_scope()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  target_unit uuid;
BEGIN
  IF auth.uid() IS NULL OR NEW.user_id = auth.uid() THEN
    -- Serialize personal calibration and draft creation with a transfer of the parent.
    SELECT workspace_unit_id INTO target_unit FROM public.instruments
      WHERE id = NEW.instrument_id AND user_id = NEW.user_id FOR UPDATE;
    IF target_unit IS NOT NULL THEN
      RAISE EXCEPTION 'instrument_requires_unit_calibration' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.transfer_personal_instrument(target_instrument uuid, target_unit uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  actor_label text;
  instrument public.instruments;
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

  IF EXISTS (SELECT FROM public.calibrations WHERE instrument_id = instrument.id AND user_id = actor)
    OR EXISTS (SELECT FROM public.calibration_execution_drafts WHERE instrument_id = instrument.id AND user_id = actor) THEN
    RAISE EXCEPTION 'instrument_transfer_has_calibration_records' USING ERRCODE = '23514';
  END IF;

  -- The event is written by this routine and authorizes the scope change in the row trigger.
  INSERT INTO public.instrument_events (instrument_id, owner_id, actor_id, actor_name, workspace_unit_id, instrument_tag, kind)
    VALUES (instrument.id, actor, actor, actor_label, target_unit, instrument.tag, 'transferred');

  UPDATE public.instruments SET workspace_unit_id = target_unit WHERE id = instrument.id;
  UPDATE public.instrument_events SET workspace_unit_id = target_unit
    WHERE instrument_id = instrument.id AND owner_id = actor AND workspace_unit_id IS NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.transfer_personal_instrument(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_personal_instrument(uuid, uuid) TO authenticated;

COMMIT;
