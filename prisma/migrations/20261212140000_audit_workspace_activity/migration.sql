BEGIN;

CREATE TABLE public.workspace_audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  workspace_unit_id uuid REFERENCES public.workspace_units(id),
  actor_id uuid NOT NULL,
  actor_name text NOT NULL,
  event_kind text NOT NULL CHECK (event_kind IN (
    'unit_review_policy_changed', 'unit_access_changed', 'instrument_critical_change',
    'calibration_certificate_opened', 'calibration_certificate_print_requested',
    'reference_pdf_download_requested', 'report_export_prepared', 'report_print_requested',
    'reference_certificate_invalidated', 'procedure_published'
  )),
  entity_id uuid,
  before_values jsonb,
  after_values jsonb,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX workspace_audit_events_unit_recent ON public.workspace_audit_events (workspace_unit_id, id DESC);
CREATE INDEX workspace_audit_events_personal_recent ON public.workspace_audit_events (actor_id, id DESC)
  WHERE workspace_unit_id IS NULL;

CREATE FUNCTION workspace_private.can_read_unit_audit(target_unit uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT workspace_private.manages_unit(target_unit, false) OR EXISTS (
    SELECT FROM public.workspace_unit_members
    WHERE unit_id = target_unit AND account_id = (SELECT auth.uid())
      AND accepted_at IS NOT NULL AND role = 'auditor'
  );
$$;
REVOKE ALL ON FUNCTION workspace_private.can_read_unit_audit(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION workspace_private.can_read_unit_audit(uuid) TO authenticated;

ALTER TABLE public.workspace_audit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workspace_audit_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.workspace_audit_events TO authenticated;
CREATE POLICY workspace_audit_events_scoped_read ON public.workspace_audit_events FOR SELECT TO authenticated USING (
  (workspace_unit_id IS NULL AND actor_id = (SELECT auth.uid()))
  OR (workspace_unit_id IS NOT NULL AND workspace_private.can_read_unit_audit(workspace_unit_id))
);

CREATE FUNCTION workspace_private.keep_workspace_audit_history()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'workspace_audit_history_immutable' USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER keep_workspace_audit_history
  BEFORE UPDATE OR DELETE OR TRUNCATE ON public.workspace_audit_events
  FOR EACH STATEMENT EXECUTE FUNCTION workspace_private.keep_workspace_audit_history();

CREATE FUNCTION workspace_private.append_workspace_audit(
  target_unit uuid, event_kind text, target_entity uuid, prior jsonb, next_values jsonb, event_details jsonb
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN RETURN; END IF;
  INSERT INTO public.workspace_audit_events
    (workspace_unit_id, actor_id, actor_name, event_kind, entity_id, before_values, after_values, details)
  VALUES (target_unit, actor, coalesce((SELECT display_name FROM public.profiles WHERE id = actor), ''),
    event_kind, target_entity, prior, next_values, event_details);
END;
$$;

CREATE FUNCTION workspace_private.audit_unit_review_policy()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM workspace_private.append_workspace_audit(NEW.id, 'unit_review_policy_changed', NEW.id,
    jsonb_build_object('required', OLD.calibration_review_required),
    jsonb_build_object('required', NEW.calibration_review_required), '{}'::jsonb);
  RETURN NEW;
END;
$$;

CREATE TRIGGER audit_unit_review_policy
  AFTER UPDATE OF calibration_review_required ON public.workspace_units
  FOR EACH ROW WHEN (OLD.calibration_review_required IS DISTINCT FROM NEW.calibration_review_required)
  EXECUTE FUNCTION workspace_private.audit_unit_review_policy();

CREATE FUNCTION workspace_private.audit_unit_member_access()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM workspace_private.append_workspace_audit(
    coalesce(NEW.unit_id, OLD.unit_id), 'unit_access_changed', coalesce(NEW.account_id, OLD.account_id),
    CASE WHEN TG_OP <> 'INSERT' THEN jsonb_build_object('role', OLD.role, 'active', OLD.accepted_at IS NOT NULL) END,
    CASE WHEN TG_OP <> 'DELETE' THEN jsonb_build_object('role', NEW.role, 'active', NEW.accepted_at IS NOT NULL) END,
    '{}'::jsonb);
  RETURN NULL;
END;
$$;

CREATE TRIGGER audit_unit_member_access
  AFTER INSERT OR UPDATE OR DELETE ON public.workspace_unit_members
  FOR EACH ROW EXECUTE FUNCTION workspace_private.audit_unit_member_access();

CREATE FUNCTION workspace_private.audit_critical_instrument_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  selected_changes jsonb;
BEGIN
  IF NEW.kind NOT IN ('created', 'replaced', 'range_changed', 'state_changed', 'transferred', 'updated') THEN
    RETURN NEW;
  END IF;
  SELECT jsonb_agg(changes.change) INTO selected_changes
    FROM jsonb_array_elements(NEW.changes) AS changes(change)
    WHERE NEW.kind <> 'updated' OR changes.change->>'field' IN ('tag', 'tolerance', 'frequency_months', 'criticality');
  IF NEW.kind = 'updated' AND selected_changes IS NULL THEN RETURN NEW; END IF;
  PERFORM workspace_private.append_workspace_audit(NEW.workspace_unit_id, 'instrument_critical_change', NEW.instrument_id,
    NULL, NULL, jsonb_build_object('operation', NEW.kind, 'tag', NEW.instrument_tag, 'changes', selected_changes));
  RETURN NEW;
END;
$$;

CREATE TRIGGER audit_critical_instrument_event
  AFTER INSERT ON public.instrument_events
  FOR EACH ROW EXECUTE FUNCTION workspace_private.audit_critical_instrument_event();

CREATE FUNCTION workspace_private.audit_instrument_deletion()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM workspace_private.append_workspace_audit(OLD.workspace_unit_id, 'instrument_critical_change', OLD.id,
    jsonb_build_object('tag', OLD.tag), NULL, jsonb_build_object('operation', 'deleted'));
  RETURN OLD;
END;
$$;

CREATE TRIGGER audit_instrument_deletion
  AFTER DELETE ON public.instruments FOR EACH ROW EXECUTE FUNCTION workspace_private.audit_instrument_deletion();

CREATE FUNCTION workspace_private.audit_reference_document_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_TABLE_NAME = 'reference_certificate_invalidations' THEN
    PERFORM workspace_private.append_workspace_audit(NULL, 'reference_certificate_invalidated', NEW.certificate_id,
      jsonb_build_object('invalidated', false), jsonb_build_object('invalidated', true), '{}'::jsonb);
  ELSE
    PERFORM workspace_private.append_workspace_audit(NULL, 'procedure_published', NEW.id,
      jsonb_build_object('published_at', OLD.published_at), jsonb_build_object('published_at', NEW.published_at),
      jsonb_build_object('revision', NEW.revision));
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER audit_reference_certificate_invalidation
  AFTER INSERT ON public.reference_certificate_invalidations
  FOR EACH ROW EXECUTE FUNCTION workspace_private.audit_reference_document_change();

CREATE TRIGGER audit_procedure_publication
  AFTER UPDATE OF published_at ON public.calibration_procedure_revisions
  FOR EACH ROW WHEN (OLD.published_at IS NULL AND NEW.published_at IS NOT NULL)
  EXECUTE FUNCTION workspace_private.audit_reference_document_change();

CREATE FUNCTION public.access_audited_calibration_certificate(target_certificate uuid, target_unit uuid, access_kind text)
RETURNS SETOF public.calibrations LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  certificate public.calibrations;
  actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR access_kind IS NULL OR access_kind NOT IN ('open', 'print') THEN
    RAISE EXCEPTION 'workspace_audit_access_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO certificate FROM public.calibrations
    WHERE id = target_certificate AND review_state = 'released'
      AND workspace_unit_id IS NOT DISTINCT FROM target_unit
      AND ((target_unit IS NULL AND user_id = actor)
        OR (target_unit IS NOT NULL AND workspace_private.can_use_instrument_unit(target_unit, false)));
  IF NOT FOUND THEN RETURN; END IF;

  PERFORM workspace_private.append_workspace_audit(target_unit,
    CASE access_kind WHEN 'open' THEN 'calibration_certificate_opened' ELSE 'calibration_certificate_print_requested' END,
    certificate.id, NULL, NULL, jsonb_build_object('certificate_number', certificate.certificate_number));
  RETURN NEXT certificate;
END;
$$;

CREATE FUNCTION public.download_audited_reference_pdf(target_certificate uuid)
RETURNS TABLE(content bytea) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  file_content bytea;
BEGIN
  SELECT pdf.content INTO file_content FROM public.reference_certificate_pdfs AS pdf
    WHERE pdf.certificate_id = target_certificate AND pdf.user_id = auth.uid();
  IF NOT FOUND THEN RETURN; END IF;

  PERFORM workspace_private.append_workspace_audit(NULL, 'reference_pdf_download_requested', target_certificate,
    NULL, NULL, jsonb_build_object('format', 'pdf'));
  RETURN QUERY SELECT file_content;
END;
$$;

CREATE FUNCTION public.record_audited_report_export(target_unit uuid, report_key text, file_format text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR (target_unit IS NOT NULL
    AND NOT workspace_private.can_use_instrument_unit(target_unit, false)) THEN
    RAISE EXCEPTION 'workspace_audit_access_forbidden' USING ERRCODE = '42501';
  END IF;
  IF report_key IS NULL OR file_format IS NULL
    OR (target_unit IS NOT NULL AND report_key NOT IN ('inventario-instrumentos', 'calibracoes-realizadas'))
    OR NOT (
      (file_format IN ('pdf', 'xlsx') AND report_key IN ('inventario-instrumentos', 'calibracoes-realizadas',
        'calibracoes-vencidas', 'instrumentos-reprovados', 'planejamento-calibracoes', 'indicadores-mensais'))
      OR (target_unit IS NULL AND file_format = 'print' AND report_key = 'relatorios')
    ) THEN
    RAISE EXCEPTION 'workspace_audit_export_invalid' USING ERRCODE = '22023';
  END IF;
  PERFORM workspace_private.append_workspace_audit(target_unit,
    CASE file_format WHEN 'print' THEN 'report_print_requested' ELSE 'report_export_prepared' END,
    NULL, NULL, NULL, jsonb_build_object('report', report_key, 'format', file_format));
END;
$$;

REVOKE ALL ON FUNCTION workspace_private.keep_workspace_audit_history(),
  workspace_private.append_workspace_audit(uuid, text, uuid, jsonb, jsonb, jsonb),
  workspace_private.audit_unit_review_policy(), workspace_private.audit_unit_member_access(),
  workspace_private.audit_critical_instrument_event(), workspace_private.audit_instrument_deletion(),
  workspace_private.audit_reference_document_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.access_audited_calibration_certificate(uuid, uuid, text),
  public.download_audited_reference_pdf(uuid), public.record_audited_report_export(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.access_audited_calibration_certificate(uuid, uuid, text),
  public.download_audited_reference_pdf(uuid), public.record_audited_report_export(uuid, text, text) TO authenticated;

COMMIT;
