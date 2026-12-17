BEGIN;

CREATE TEMP TABLE audit_accounts (kind text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), role text NOT NULL);
INSERT INTO audit_accounts (kind, role) VALUES ('owner','admin'), ('operator','user'), ('auditor','user'), ('outsider','user');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, role, kind, 'Cargo de teste' FROM audit_accounts;
GRANT SELECT ON audit_accounts TO authenticated;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner_id uuid := (SELECT id FROM audit_accounts WHERE kind = 'owner');
  operator_id uuid := (SELECT id FROM audit_accounts WHERE kind = 'operator');
  auditor_id uuid := (SELECT id FROM audit_accounts WHERE kind = 'auditor');
  outsider_id uuid := (SELECT id FROM audit_accounts WHERE kind = 'outsider');
  unit_key uuid;
  instrument_key uuid;
  calibration_key uuid;
  pending_key uuid;
  reference_key uuid;
  standard_key uuid;
  payload jsonb;
  points jsonb;
  test_pdf bytea := convert_to('%PDF-1.4 fixture', 'UTF8');
BEGIN
  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  unit_key := public.create_workspace_organization('Audit fixture', 'Audit unit');
  PERFORM public.set_unit_calibration_review(unit_key, true);
  PERFORM public.set_unit_calibration_review(unit_key, true);
  PERFORM public.set_unit_calibration_review(unit_key, false);
  PERFORM public.invite_workspace_unit_member(unit_key, operator_id, 'technician');
  PERFORM public.invite_workspace_unit_member(unit_key, auditor_id, 'auditor');

  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
    VALUES (unit_key, 'AUDIT-01', 'Audit fixture', 'Lab', 'Pressão', 0, 100, 'bar', 1)
    RETURNING id INTO instrument_key;
  UPDATE public.instruments SET tolerance = 2, description = 'Edited description' WHERE id = instrument_key;
  SELECT jsonb_agg(jsonb_build_object('reference', point, 'indicated', point, 'uncertainty', 0.1,
    'phase', 'As Found', 'cycle', cycle, 'signal', NULL)) INTO points FROM (VALUES (0), (25), (50), (75), (100)) AS readings(point)
      CROSS JOIN (VALUES ('Ascendente'), ('Descendente')) AS cycles(cycle);
  payload := jsonb_build_object('instrument_id', instrument_key, 'workspace_unit_id', unit_key,
    'execution_date', (now() AT TIME ZONE 'America/Sao_Paulo')::date, 'technician', 'Fixture',
    'company', 'Fixture', 'client', 'Fixture', 'standard', 'Manual', 'traceability', 'Chain', 'procedure', 'Comparison',
    'points', points);
  calibration_key := public.finalize_calibration_execution(gen_random_uuid(), NULL, payload);

  IF NOT EXISTS (SELECT FROM public.access_audited_calibration_certificate(calibration_key, unit_key, 'open'))
    OR EXISTS (SELECT FROM public.access_audited_calibration_certificate(calibration_key, NULL, 'open')) THEN
    RAISE EXCEPTION 'Certificate access failed to respect the inventory scope';
  END IF;
  PERFORM public.access_audited_calibration_certificate(calibration_key, unit_key, 'print');
  PERFORM public.record_audited_report_export(unit_key, 'inventario-instrumentos', 'xlsx');
  PERFORM public.record_audited_report_export(unit_key, 'planejamento-calibracoes', 'pdf');
  BEGIN
    PERFORM public.record_audited_report_export(unit_key, 'ordens-servico', 'pdf');
    RAISE EXCEPTION 'A technician could directly export a report reserved for managers and auditors';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public.record_audited_report_export(NULL, 'inventario-instrumentos', 'pdf');
  IF EXISTS (SELECT FROM public.workspace_audit_events WHERE workspace_unit_id = unit_key)
    OR (SELECT count(*) FROM public.workspace_audit_events WHERE workspace_unit_id IS NULL AND event_kind = 'report_export_prepared') <> 1 THEN
    RAISE EXCEPTION 'The operator got team audit access or lost their personal log';
  END IF;

  INSERT INTO public.reference_standards (code, description, quantity, unit, range_min, range_max)
    VALUES ('AUDIT-REF', 'Reference scope', 'Pressão', 'bar', 0, 100) RETURNING id INTO standard_key;
  INSERT INTO public.reference_standard_certificates (
    standard_id, issuer, certificate_number, revision, issued_on, valid_until, quantity, unit,
    range_min, range_max, uncertainty, scope, traceability
  ) VALUES (standard_key, 'Lab', 'AUDIT-PDF', 1, current_date, current_date, 'Pressão', 'bar',
    0, 100, 0.1, 'Fixture', 'Chain') RETURNING id INTO reference_key;
  INSERT INTO public.reference_certificate_pdfs (certificate_id, content) VALUES (reference_key, test_pdf);
  IF (SELECT content FROM public.download_audited_reference_pdf(reference_key)) IS DISTINCT FROM test_pdf THEN
    RAISE EXCEPTION 'Audited reference PDF changed the attachment';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', outsider_id::text, true);
  IF EXISTS (SELECT FROM public.access_audited_calibration_certificate(calibration_key, unit_key, 'open'))
    OR EXISTS (SELECT FROM public.download_audited_reference_pdf(reference_key))
    OR EXISTS (SELECT FROM public.workspace_audit_events) THEN
    RAISE EXCEPTION 'An outsider accessed data or audit history';
  END IF;
  BEGIN
    PERFORM public.record_audited_report_export(unit_key, 'inventario-instrumentos', 'xlsx');
    RAISE EXCEPTION 'An outsider could prepare a team export';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.record_audited_report_export(unit_key, 'planejamento-calibracoes', 'pdf');
    RAISE EXCEPTION 'An outsider could export unit planning data';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.record_audited_report_export(unit_key, 'ordens-servico', 'pdf');
    RAISE EXCEPTION 'An outsider could export unit work orders';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', auditor_id::text, true);
  IF EXISTS (SELECT FROM public.workspace_audit_events WHERE workspace_unit_id = unit_key) THEN
    RAISE EXCEPTION 'A pending invitation granted audit access';
  END IF;
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  PERFORM public.record_audited_report_export(unit_key, 'padroes-utilizados', 'xlsx');
  PERFORM public.record_audited_report_export(unit_key, 'ordens-servico', 'pdf');
  IF EXISTS (SELECT FROM public.workspace_audit_events WHERE workspace_unit_id IS NULL)
    OR (SELECT count(*) FROM public.workspace_audit_events WHERE event_kind = 'unit_review_policy_changed') <> 2
    OR (SELECT count(*) FROM public.workspace_audit_events WHERE event_kind = 'calibration_certificate_opened' AND entity_id = calibration_key) <> 1
    OR NOT EXISTS (SELECT FROM public.workspace_audit_events WHERE event_kind = 'report_export_prepared'
      AND actor_id = operator_id AND details = '{"report":"inventario-instrumentos","format":"xlsx"}')
    OR NOT EXISTS (SELECT FROM public.workspace_audit_events WHERE event_kind = 'report_export_prepared'
      AND workspace_unit_id = unit_key AND actor_id = operator_id AND details = '{"report":"planejamento-calibracoes","format":"pdf"}')
    OR (SELECT count(*) FROM public.workspace_audit_events WHERE event_kind = 'report_export_prepared'
      AND workspace_unit_id = unit_key AND actor_id = auditor_id AND details->>'report' IN ('padroes-utilizados', 'ordens-servico')) <> 2
    OR NOT EXISTS (SELECT FROM public.workspace_audit_events WHERE event_kind = 'instrument_critical_change'
      AND entity_id = instrument_key AND details->'changes' = '[{"field":"tolerance","before":1,"after":2}]') THEN
    RAISE EXCEPTION 'Audit attribution, data minimization, or isolation failed';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  PERFORM public.set_unit_calibration_review(unit_key, true);
  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  pending_key := public.finalize_calibration_execution(gen_random_uuid(), NULL, payload);
  IF EXISTS (SELECT FROM public.access_audited_calibration_certificate(pending_key, unit_key, 'open')) THEN
    RAISE EXCEPTION 'A pending calibration was exposed as an issued certificate';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  IF EXISTS (SELECT FROM public.workspace_audit_events WHERE entity_id = pending_key) THEN
    RAISE EXCEPTION 'A denied certificate request created a success event';
  END IF;
  PERFORM public.revoke_workspace_unit_member(unit_key, auditor_id);
  IF NOT EXISTS (SELECT FROM public.workspace_audit_events WHERE event_kind = 'unit_access_changed'
    AND entity_id = auditor_id AND before_values = '{"role":"auditor","active":true}' AND after_values IS NULL) THEN
    RAISE EXCEPTION 'Revocation was not audited';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', auditor_id::text, true);
  IF EXISTS (SELECT FROM public.workspace_audit_events WHERE workspace_unit_id = unit_key) THEN
    RAISE EXCEPTION 'A revoked auditor kept access to the trail';
  END IF;
END;
$$;

RESET ROLE;
DO $$
BEGIN
  BEGIN
    UPDATE public.workspace_audit_events SET actor_name = 'Altered' WHERE false;
    RAISE EXCEPTION 'Audit mutation was permitted';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'workspace_audit_history_immutable' THEN RAISE; END IF;
  END;
END;
$$;

ROLLBACK;
