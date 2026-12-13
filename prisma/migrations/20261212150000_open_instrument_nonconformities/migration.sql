BEGIN;

ALTER TABLE public.workspace_units
  ADD COLUMN block_failed_calibration boolean NOT NULL DEFAULT false;

CREATE TABLE public.instrument_nonconformities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_unit_id uuid NOT NULL REFERENCES public.workspace_units(id),
  instrument_id uuid NOT NULL REFERENCES public.instruments(id) ON DELETE RESTRICT,
  calibration_id uuid NOT NULL UNIQUE REFERENCES public.calibrations(id),
  previous_calibration_id uuid REFERENCES public.calibrations(id),
  instrument_tag text NOT NULL,
  prior_operational_status text,
  impact_from date,
  impact_until date NOT NULL,
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'closed')),
  affected_products text NOT NULL DEFAULT '',
  affected_processes text NOT NULL DEFAULT '',
  affected_area text NOT NULL DEFAULT '',
  affected_responsible text NOT NULL DEFAULT '',
  opened_by uuid NOT NULL,
  opened_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  assessed_by uuid,
  assessed_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  CONSTRAINT nonconformity_impact_dates CHECK (impact_from IS NULL OR impact_from <= impact_until)
);

CREATE INDEX instrument_nonconformities_unit_recent ON public.instrument_nonconformities (workspace_unit_id, opened_at DESC);
CREATE INDEX instrument_nonconformities_open_instrument ON public.instrument_nonconformities (instrument_id) WHERE state = 'open';
ALTER TABLE public.instrument_nonconformities ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.instrument_nonconformities FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.instrument_nonconformities TO authenticated;
CREATE POLICY instrument_nonconformities_read ON public.instrument_nonconformities FOR SELECT TO authenticated
  USING (workspace_private.can_use_instrument_unit(workspace_unit_id, false));

ALTER TABLE public.workspace_audit_events
  DROP CONSTRAINT workspace_audit_events_event_kind_check,
  ADD CONSTRAINT workspace_audit_events_event_kind_check CHECK (event_kind IN (
    'unit_review_policy_changed', 'unit_access_changed', 'instrument_critical_change',
    'calibration_certificate_opened', 'calibration_certificate_print_requested',
    'reference_pdf_download_requested', 'report_export_prepared', 'report_print_requested',
    'reference_certificate_invalidated', 'procedure_published',
    'unit_nonconformity_policy_changed', 'instrument_nonconformity_opened', 'nonconformity_impact_updated'
  ));

CREATE FUNCTION public.set_unit_nonconformity_policy(target_unit uuid, enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  prior boolean;
BEGIN
  IF enabled IS NULL OR NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'nonconformity_policy_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT block_failed_calibration INTO prior FROM public.workspace_units WHERE id = target_unit FOR NO KEY UPDATE;
  IF NOT FOUND OR NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'nonconformity_policy_forbidden' USING ERRCODE = '42501';
  END IF;
  IF prior IS NOT DISTINCT FROM enabled THEN RETURN; END IF;

  UPDATE public.workspace_units SET block_failed_calibration = enabled WHERE id = target_unit;
  PERFORM workspace_private.append_workspace_audit(target_unit, 'unit_nonconformity_policy_changed', target_unit,
    jsonb_build_object('enabled', prior), jsonb_build_object('enabled', enabled), '{}'::jsonb);
END;
$$;

CREATE FUNCTION workspace_private.keep_instrument_nonconformity_block()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.operational_status IS DISTINCT FROM 'Bloqueado' AND EXISTS (
    SELECT FROM public.instrument_nonconformities WHERE instrument_id = NEW.id AND state = 'open'
  ) THEN
    RAISE EXCEPTION 'instrument_has_open_nonconformity' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER keep_instrument_nonconformity_block_before
  BEFORE UPDATE OF operational_status ON public.instruments
  FOR EACH ROW EXECUTE FUNCTION workspace_private.keep_instrument_nonconformity_block();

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
    -- Approval projects only metrological fields through the nested calibration trigger.
    IF TG_OP = 'UPDATE' AND pg_trigger_depth() = 2
      AND (
        (to_jsonb(NEW) - ARRAY['last_result', 'last_calibration', 'next_calibration'])
          IS NOT DISTINCT FROM (to_jsonb(OLD) - ARRAY['last_result', 'last_calibration', 'next_calibration'])
        OR (NEW.operational_status = 'Bloqueado'
          AND (to_jsonb(NEW) - 'operational_status') IS NOT DISTINCT FROM (to_jsonb(OLD) - 'operational_status')
          AND EXISTS (SELECT FROM public.instrument_nonconformities
            WHERE instrument_id = NEW.id AND workspace_unit_id = intended_unit AND state = 'open'))
      )
      AND EXISTS (
        SELECT FROM public.calibrations AS calibration
        JOIN public.calibration_review_events AS event ON event.calibration_id = calibration.id
        WHERE calibration.instrument_id = NEW.id AND calibration.workspace_unit_id = intended_unit
          AND calibration.review_state = 'released' AND event.action = 'approve' AND event.actor_id = auth.uid()
      ) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'workspace_write_forbidden' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION workspace_private.open_nonconformity_on_failure()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  prior public.calibrations;
  instrument public.instruments;
  opened_id uuid;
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

  INSERT INTO public.instrument_nonconformities (
    workspace_unit_id, instrument_id, calibration_id, previous_calibration_id, instrument_tag,
    prior_operational_status, impact_from, impact_until, affected_area, affected_responsible, opened_by
  ) VALUES (
    NEW.workspace_unit_id, instrument.id, NEW.id, prior.id, instrument.tag,
    instrument.operational_status, prior.execution_date, NEW.execution_date,
    coalesce(NEW.snapshot->>'area', ''), coalesce(NEW.snapshot->>'responsible', ''), coalesce(auth.uid(), NEW.user_id)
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

CREATE TRIGGER open_nonconformity_on_failure_after
  AFTER INSERT OR UPDATE OF review_state ON public.calibrations
  FOR EACH ROW EXECUTE FUNCTION workspace_private.open_nonconformity_on_failure();

CREATE FUNCTION public.assess_instrument_nonconformity(target_case uuid, expected_version integer, impact jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item public.instrument_nonconformities;
  impact_key text;
BEGIN
  IF jsonb_typeof(impact) IS DISTINCT FROM 'object' OR expected_version IS NULL OR expected_version < 1 THEN
    RAISE EXCEPTION 'nonconformity_impact_invalid' USING ERRCODE = '22023';
  END IF;
  FOR impact_key IN SELECT unnest(ARRAY['products', 'processes', 'area', 'responsible']) LOOP
    IF jsonb_typeof(impact->impact_key) IS DISTINCT FROM 'string'
      OR char_length(btrim(impact->>impact_key)) NOT BETWEEN 1 AND 1000
      OR (impact->>impact_key) !~ '[^[:space:]]' THEN
      RAISE EXCEPTION 'nonconformity_impact_invalid' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  SELECT * INTO item FROM public.instrument_nonconformities WHERE id = target_case;
  IF NOT FOUND OR NOT workspace_private.can_use_instrument_unit(item.workspace_unit_id, true) THEN
    RAISE EXCEPTION 'nonconformity_impact_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.workspace_units WHERE id = item.workspace_unit_id FOR NO KEY UPDATE;
  IF NOT workspace_private.can_use_instrument_unit(item.workspace_unit_id, true) THEN
    RAISE EXCEPTION 'nonconformity_impact_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO item FROM public.instrument_nonconformities WHERE id = target_case FOR UPDATE;
  IF NOT FOUND OR item.state <> 'open' OR item.version <> expected_version THEN
    RAISE EXCEPTION 'nonconformity_impact_changed' USING ERRCODE = '23514';
  END IF;

  UPDATE public.instrument_nonconformities
    SET affected_products = btrim(impact->>'products'),
        affected_processes = btrim(impact->>'processes'),
        affected_area = btrim(impact->>'area'),
        affected_responsible = btrim(impact->>'responsible'),
        assessed_by = auth.uid(), assessed_at = clock_timestamp(), version = item.version + 1
    WHERE id = item.id;
  PERFORM workspace_private.append_workspace_audit(item.workspace_unit_id, 'nonconformity_impact_updated', item.id,
    jsonb_build_object('version', item.version), jsonb_build_object('version', item.version + 1), '{}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION workspace_private.keep_instrument_nonconformity_block(),
  workspace_private.open_nonconformity_on_failure() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_unit_nonconformity_policy(uuid, boolean),
  public.assess_instrument_nonconformity(uuid, integer, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_unit_nonconformity_policy(uuid, boolean),
  public.assess_instrument_nonconformity(uuid, integer, jsonb) TO authenticated;

COMMIT;
