BEGIN;

CREATE FUNCTION workspace_private.has_completed_workspace_profile()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT FROM public.profiles
    WHERE id = (SELECT auth.uid()) AND display_name ~ '[^[:space:]]' AND job_title ~ '[^[:space:]]'
  );
$$;

REVOKE ALL ON FUNCTION workspace_private.has_completed_workspace_profile() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION workspace_private.has_completed_workspace_profile() TO authenticated;

CREATE OR REPLACE FUNCTION public.can_operate_workspace()
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT workspace_private.has_completed_workspace_profile() AND EXISTS (
    SELECT FROM public.profiles WHERE id = (SELECT auth.uid()) AND role IN ('admin', 'user', 'technician')
  );
$$;

CREATE FUNCTION workspace_private.effective_unit_role(target_unit uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN organization.created_by = auth.uid() THEN 'owner' ELSE member.role END
  FROM public.workspace_units AS unit
  JOIN public.workspace_organizations AS organization ON organization.id = unit.organization_id
  LEFT JOIN public.workspace_unit_members AS member
    ON member.unit_id = unit.id AND member.account_id = auth.uid() AND member.accepted_at IS NOT NULL
  WHERE unit.id = target_unit AND workspace_private.has_completed_workspace_profile();
$$;

REVOKE ALL ON FUNCTION workspace_private.effective_unit_role(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION workspace_private.effective_unit_role(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION workspace_private.manages_unit(target_unit uuid, organization_only boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(role = 'owner' OR (organization_only IS FALSE AND role = 'admin'), false)
  FROM (SELECT workspace_private.effective_unit_role(target_unit) AS role) AS access;
$$;

CREATE OR REPLACE FUNCTION workspace_private.can_use_instrument_unit(target_unit uuid, write_required boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(role IN ('owner', 'admin', 'technician') OR (write_required IS FALSE AND role IS NOT NULL), false)
  FROM (SELECT workspace_private.effective_unit_role(target_unit) AS role) AS access;
$$;

CREATE OR REPLACE FUNCTION workspace_private.can_read_unit_audit(target_unit uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(workspace_private.effective_unit_role(target_unit) IN ('owner', 'admin', 'auditor'), false);
$$;

ALTER POLICY work_orders_read ON public.work_orders
  USING (workspace_private.effective_unit_role(workspace_unit_id) IN ('owner', 'admin', 'technician', 'auditor'));

ALTER POLICY instrument_nonconformities_read ON public.instrument_nonconformities
  USING (workspace_private.effective_unit_role(workspace_unit_id) IN ('owner', 'admin', 'technician', 'auditor'));

ALTER POLICY calibration_alert_delivery_read ON public.calibration_alert_deliveries
  USING (workspace_private.effective_unit_role(workspace_unit_id) IN ('owner', 'admin', 'technician') AND (
    workspace_private.manages_unit(workspace_unit_id, false) OR (channel = 'in_app' AND recipient_id = auth.uid())
  ));

CREATE OR REPLACE FUNCTION public.mark_calibration_alert_read(target_alert uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.calibration_alert_deliveries SET read_at = COALESCE(read_at, clock_timestamp())
  WHERE id = target_alert AND recipient_id = auth.uid() AND channel = 'in_app'
    AND workspace_private.effective_unit_role(workspace_unit_id) IN ('owner', 'admin', 'technician');
$$;

CREATE OR REPLACE FUNCTION public.download_work_order_file(target_order uuid, target_file uuid)
RETURNS TABLE (file_name text, mime_type text, content bytea)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor_role text;
BEGIN
  SELECT workspace_private.effective_unit_role(item.workspace_unit_id) INTO actor_role
  FROM public.work_orders AS item WHERE item.id = target_order;
  IF actor_role IS NULL THEN RETURN; END IF;
  IF actor_role NOT IN ('owner', 'admin', 'technician', 'auditor') THEN
    RAISE EXCEPTION 'work_order_download_forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT attachment.file_name, attachment.mime_type, attachment.content
  FROM public.work_order_attachments AS attachment
  WHERE attachment.work_order_id = target_order AND attachment.id = target_file;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_audited_report_export(target_unit uuid, report_key text, file_format text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor_role text;
  operational_export boolean;
BEGIN
  IF report_key IS NULL OR file_format IS NULL
    OR (target_unit IS NULL AND report_key = 'ordens-servico')
    OR NOT (
      (file_format IN ('pdf', 'xlsx') AND report_key IN ('inventario-instrumentos', 'calibracoes-realizadas',
        'calibracoes-vencidas', 'instrumentos-reprovados', 'planejamento-calibracoes', 'indicadores-mensais', 'padroes-utilizados', 'ordens-servico'))
      OR (target_unit IS NULL AND file_format = 'print' AND report_key = 'relatorios')
    ) THEN
    RAISE EXCEPTION 'workspace_audit_export_invalid' USING ERRCODE = '22023';
  END IF;

  IF NOT workspace_private.has_completed_workspace_profile() THEN
    RAISE EXCEPTION 'workspace_audit_access_forbidden' USING ERRCODE = '42501';
  END IF;
  IF target_unit IS NULL THEN
    SELECT profile.role INTO actor_role FROM public.profiles AS profile WHERE profile.id = auth.uid();
  ELSE
    actor_role := workspace_private.effective_unit_role(target_unit);
  END IF;
  operational_export := report_key IN ('inventario-instrumentos', 'calibracoes-realizadas', 'planejamento-calibracoes');
  IF actor_role IS NULL OR NOT (
    actor_role IN ('owner', 'admin', 'auditor')
    OR (operational_export AND actor_role IN ('user', 'technician'))
  ) THEN
    RAISE EXCEPTION 'workspace_audit_access_forbidden' USING ERRCODE = '42501';
  END IF;

  PERFORM workspace_private.append_workspace_audit(target_unit,
    CASE file_format WHEN 'print' THEN 'report_print_requested' ELSE 'report_export_prepared' END,
    NULL, NULL, NULL, jsonb_build_object('report', report_key, 'format', file_format));
END;
$$;



CREATE OR REPLACE FUNCTION public.create_workspace_organization(organization_name text, first_unit_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  organization_key uuid;
  unit_key uuid;
BEGIN
  IF NOT workspace_private.has_completed_workspace_profile() OR NOT EXISTS (SELECT FROM public.profiles WHERE id = auth.uid() AND role = 'admin' FOR SHARE) THEN
    RAISE EXCEPTION 'workspace_organization_forbidden' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.workspace_organizations (name, created_by)
    VALUES (btrim(organization_name), auth.uid()) RETURNING id INTO organization_key;
  INSERT INTO public.workspace_units (organization_id, name)
    VALUES (organization_key, btrim(first_unit_name)) RETURNING id INTO unit_key;
  RETURN unit_key;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_workspace_unit(target_organization uuid, unit_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  unit_key uuid;
BEGIN
  IF NOT workspace_private.has_completed_workspace_profile() OR NOT EXISTS (SELECT FROM public.workspace_organizations WHERE id = target_organization AND created_by = auth.uid()) THEN
    RAISE EXCEPTION 'workspace_unit_forbidden' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.workspace_units (organization_id, name)
    VALUES (target_organization, btrim(unit_name)) RETURNING id INTO unit_key;
  RETURN unit_key;
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_calibration_review(
  target_calibration uuid, expected_state text, decision text, decision_reason text
)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  actor_role text;
  actor_label text;
  calibration public.calibrations;
  next_state text;
  required_role text;
  reason text := btrim(decision_reason);
BEGIN
  IF NOT workspace_private.has_completed_workspace_profile() THEN
    RAISE EXCEPTION 'workspace_profile_incomplete' USING ERRCODE = '42501';
  END IF;
  IF actor IS NULL OR decision IS NULL OR decision NOT IN ('accept', 'reject')
    OR reason IS NULL OR char_length(reason) NOT BETWEEN 1 AND 1000 OR reason !~ '[^[:space:]]'
    OR expected_state IS NULL OR expected_state NOT IN ('pending_review', 'pending_approval') THEN
    RAISE EXCEPTION 'calibration_review_invalid' USING ERRCODE = '22023';
  END IF;
  required_role := CASE expected_state WHEN 'pending_review' THEN 'reviewer' ELSE 'approver' END;

  SELECT * INTO calibration FROM public.calibrations WHERE id = target_calibration;
  IF NOT FOUND OR calibration.workspace_unit_id IS NULL OR calibration.user_id = actor OR NOT EXISTS (
    SELECT FROM public.workspace_unit_members
    WHERE unit_id = calibration.workspace_unit_id AND account_id = actor
      AND accepted_at IS NOT NULL AND role = required_role
  ) THEN
    RAISE EXCEPTION 'calibration_review_forbidden' USING ERRCODE = '42501';
  END IF;

  PERFORM FROM public.workspace_units WHERE id = calibration.workspace_unit_id FOR NO KEY UPDATE;
  SELECT role INTO actor_role FROM public.workspace_unit_members
    WHERE unit_id = calibration.workspace_unit_id AND account_id = actor AND accepted_at IS NOT NULL;
  IF actor_role IS DISTINCT FROM required_role THEN
    RAISE EXCEPTION 'calibration_review_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT display_name INTO actor_label FROM public.profiles WHERE id = actor;

  PERFORM FROM public.instruments WHERE id = calibration.instrument_id FOR UPDATE;
  SELECT * INTO calibration FROM public.calibrations WHERE id = target_calibration FOR UPDATE;
  IF NOT FOUND OR calibration.review_state IS DISTINCT FROM expected_state THEN
    RAISE EXCEPTION 'calibration_review_state_changed' USING ERRCODE = '23514';
  END IF;
  IF expected_state = 'pending_approval' AND EXISTS (
    SELECT FROM public.calibration_review_events WHERE calibration_id = target_calibration
      AND action = 'review' AND actor_id = actor
  ) THEN
    RAISE EXCEPTION 'calibration_review_independence_required' USING ERRCODE = '42501';
  END IF;

  next_state := CASE
    WHEN decision = 'reject' THEN 'rejected'
    WHEN expected_state = 'pending_review' THEN 'pending_approval'
    ELSE 'released'
  END;
  IF next_state = 'released' AND calibration.reference_certificate_id IS NOT NULL THEN
    -- Reference invalidation locks the same standard before registering its decision.
    PERFORM FROM public.reference_standards AS standard
      JOIN public.reference_standard_certificates AS certificate ON certificate.standard_id = standard.id
      WHERE certificate.id = calibration.reference_certificate_id FOR SHARE OF standard;
    IF EXISTS (SELECT FROM public.reference_certificate_invalidations
      WHERE certificate_id = calibration.reference_certificate_id) THEN
      RAISE EXCEPTION 'calibration_review_reference_invalidated' USING ERRCODE = '23514';
    END IF;
  END IF;

  INSERT INTO public.calibration_review_events
    (calibration_id, actor_id, actor_name, action, from_state, to_state, reason)
  VALUES (calibration.id, actor, coalesce(actor_label, ''),
    CASE WHEN decision = 'reject' THEN 'reject'
      WHEN expected_state = 'pending_review' THEN 'review' ELSE 'approve' END,
    expected_state, next_state, reason);
  UPDATE public.calibrations SET review_state = next_state WHERE id = calibration.id;
  RETURN next_state;
END;
$$;

CREATE OR REPLACE FUNCTION workspace_private.certificate_signer_role(target_unit uuid, author_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  role_label text;
BEGIN
  IF NOT workspace_private.has_completed_workspace_profile() THEN RETURN NULL; END IF;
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

CREATE OR REPLACE FUNCTION public.get_nonconformity_insights(
  target_unit uuid, starts_on date, ends_on date, target_instrument uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  insights jsonb;
BEGIN
  IF COALESCE(workspace_private.effective_unit_role(target_unit), '') NOT IN ('owner', 'admin', 'technician', 'auditor') THEN
    RAISE EXCEPTION 'nonconformity_insights_forbidden' USING ERRCODE = '42501';
  END IF;
  IF starts_on IS NULL OR ends_on IS NULL OR starts_on > ends_on THEN
    RAISE EXCEPTION 'nonconformity_insights_invalid_period' USING ERRCODE = '22023';
  END IF;

  WITH released AS MATERIALIZED (
    SELECT calibration.id, calibration.instrument_id, calibration.execution_date, calibration.created_at,
      calibration.procedure, calibration.procedure_revision_id, calibration.snapshot, calibration.points, calibration.result
    FROM public.calibrations AS calibration
    WHERE calibration.workspace_unit_id = target_unit AND calibration.review_state = 'released'
      AND calibration.execution_date BETWEEN starts_on AND ends_on
      AND (target_instrument IS NULL OR calibration.instrument_id = target_instrument)
  ),
  breakdown AS (
    SELECT dimension.kind, min(dimension.label) AS label, count(*) AS total,
      count(*) FILTER (WHERE result = 'Reprovado') AS failed
    FROM released
    CROSS JOIN LATERAL (VALUES
      ('model', nullif(btrim(snapshot->>'model'), '')),
      ('manufacturer', nullif(btrim(snapshot->>'manufacturer'), '')),
      ('area', nullif(btrim(snapshot->>'area'), ''))
    ) AS dimension(kind, label)
    GROUP BY dimension.kind, lower(dimension.label)
  ),
  occurrences AS (
    SELECT latest.instrument_id, latest.instrument_tag AS tag, latest.total, latest.impact_until AS last_failure
    FROM (
      SELECT DISTINCT ON (item.instrument_id) item.instrument_id, item.instrument_tag, item.impact_until,
        count(*) OVER (PARTITION BY item.instrument_id) AS total
      FROM released
      JOIN public.instrument_nonconformities AS item ON item.calibration_id = released.id
      WHERE item.workspace_unit_id = target_unit
      ORDER BY item.instrument_id, item.impact_until DESC, item.opened_at DESC, item.id DESC
    ) AS latest
    WHERE latest.total >= 2
  ),
  -- Compare the next As Found to the previous calibration in the same unit, even before the period.
  comparisons AS (
    SELECT current_calibration.id AS calibration_id, previous.id AS previous_calibration_id,
      current_calibration.instrument_id, current_calibration.snapshot->>'tag' AS tag,
      current_calibration.execution_date AS current_date, current_calibration.created_at, previous.execution_date AS previous_date,
      current_calibration.snapshot->>'unit' AS unit, greatest_change.*
    FROM released AS current_calibration
    CROSS JOIN LATERAL (
      SELECT calibration.id, calibration.execution_date, calibration.procedure, calibration.procedure_revision_id,
        calibration.snapshot, calibration.points
      FROM public.calibrations AS calibration
      WHERE calibration.workspace_unit_id = target_unit AND calibration.review_state = 'released'
        AND calibration.instrument_id = current_calibration.instrument_id
        AND (calibration.execution_date, calibration.created_at, calibration.id)
          < (current_calibration.execution_date, current_calibration.created_at, current_calibration.id)
      ORDER BY calibration.execution_date DESC, calibration.created_at DESC, calibration.id DESC
      LIMIT 1
    ) AS previous
    CROSS JOIN LATERAL (
      WITH mean_errors AS (
        SELECT reading.source, (sample->>'reference')::numeric AS reference, sample->>'cycle' AS cycle,
          avg((sample->>'indicated')::numeric - (sample->>'reference')::numeric) AS signed_error
        FROM (VALUES
          ('current', current_calibration.points, 'As Found'),
          ('previous', previous.points, CASE WHEN previous.points @> '[{"phase":"As Left"}]'::jsonb
            THEN 'As Left' ELSE 'As Found' END)
        ) AS reading(source, points, phase)
        CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(reading.points) = 'array'
          THEN reading.points ELSE '[]'::jsonb END) AS point(sample)
        WHERE sample->>'phase' = reading.phase AND sample->>'cycle' IN ('Ascendente', 'Descendente')
          AND jsonb_typeof(sample->'reference') = 'number' AND jsonb_typeof(sample->'indicated') = 'number'
        GROUP BY reading.source, (sample->>'reference')::numeric, sample->>'cycle'
      )
      SELECT observed.reference, observed.cycle, before.signed_error AS previous_error,
        observed.signed_error AS current_error, observed.signed_error - before.signed_error AS delta,
        count(*) OVER () AS comparable_points
      FROM mean_errors AS observed
      JOIN mean_errors AS before USING (reference, cycle)
      WHERE observed.source = 'current' AND before.source = 'previous'
      ORDER BY abs(observed.signed_error - before.signed_error) DESC, observed.reference, observed.cycle
      LIMIT 1
    ) AS greatest_change
    WHERE nullif(current_calibration.snapshot->>'unit', '') = previous.snapshot->>'unit'
      AND current_calibration.snapshot->'variable' = previous.snapshot->'variable'
      AND current_calibration.snapshot->'range_min' = previous.snapshot->'range_min'
      AND current_calibration.snapshot->'range_max' = previous.snapshot->'range_max'
      AND current_calibration.procedure = previous.procedure
      AND current_calibration.procedure_revision_id IS NOT DISTINCT FROM previous.procedure_revision_id
  ),
  recent_comparisons AS (
    SELECT comparisons.*, count(*) OVER () AS total_comparisons
    FROM comparisons ORDER BY comparisons.current_date DESC, created_at DESC, calibration_id DESC LIMIT 100
  )
  SELECT jsonb_build_object(
    'released', (SELECT count(*) FROM released),
    'failed', (SELECT count(*) FROM released WHERE result = 'Reprovado'),
    'breakdown', coalesce((SELECT jsonb_agg(to_jsonb(breakdown) ORDER BY kind, failed DESC, total DESC, label) FROM breakdown), '[]'::jsonb),
    'recurrences', coalesce((SELECT jsonb_agg(to_jsonb(occurrences) ORDER BY total DESC, last_failure DESC, instrument_id) FROM occurrences), '[]'::jsonb),
    'drift_total', coalesce((SELECT max(total_comparisons) FROM recent_comparisons), 0),
    'drift', coalesce((SELECT jsonb_agg(to_jsonb(recent_comparisons) - 'total_comparisons'
      ORDER BY recent_comparisons.current_date DESC, created_at DESC, calibration_id DESC) FROM recent_comparisons), '[]'::jsonb)
  ) INTO insights;
  RETURN insights;
END;
$$;

CREATE OR REPLACE FUNCTION public.download_audited_reference_pdf(target_certificate uuid)
RETURNS TABLE(content bytea) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  file_content bytea;
BEGIN
  IF NOT workspace_private.has_completed_workspace_profile() THEN
    RAISE EXCEPTION 'workspace_profile_incomplete' USING ERRCODE = '42501';
  END IF;
  SELECT pdf.content INTO file_content FROM public.reference_certificate_pdfs AS pdf
    WHERE pdf.certificate_id = target_certificate AND pdf.user_id = auth.uid();
  IF NOT FOUND THEN RETURN; END IF;

  PERFORM workspace_private.append_workspace_audit(NULL, 'reference_pdf_download_requested', target_certificate,
    NULL, NULL, jsonb_build_object('format', 'pdf'));
  RETURN QUERY SELECT file_content;
END;
$$;

CREATE OR REPLACE FUNCTION public.stage_device_reading(target_execution uuid, capture jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  draft public.calibration_execution_drafts;
  instrument public.instruments;
  stored public.device_reading_reviews;
  source_id text := capture->'device'->>'id';
  session_key text := capture->>'session_id';
  frame_id text := capture->>'id';
  source_time timestamptz;
  bridge_time timestamptz;
  received timestamptz;
  issue text;
  value numeric;
  position integer;
  point jsonb;
BEGIN
  IF NOT public.can_operate_workspace() THEN RAISE EXCEPTION 'device_review_auth' USING ERRCODE = '42501'; END IF;
  IF jsonb_typeof(capture) IS DISTINCT FROM 'object' OR pg_column_size(capture) > 16384
    OR coalesce(length(btrim(source_id)), 0) NOT BETWEEN 1 AND 160
    OR coalesce(length(btrim(session_key)), 0) NOT BETWEEN 1 AND 160
    OR coalesce(length(btrim(frame_id)), 0) NOT BETWEEN 1 AND 160
    OR capture->'target' IS NOT NULL
    OR capture->'adapter'->>'id' IS DISTINCT FROM 'simulator'
    OR capture->'adapter'->>'version' IS DISTINCT FROM '1.0.0'
    OR capture->>'protocol' IS DISTINCT FROM 'simulator-json'
    OR capture->>'transport' IS DISTINCT FROM 'internal'
    OR coalesce(capture->>'quality', '') NOT IN ('valid', 'invalid', 'unstable', 'delayed', 'duplicate', 'frozen', 'out_of_range')
    THEN RAISE EXCEPTION 'device_review_invalid'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array(actor, source_id, session_key)::text, 0));
  SELECT * INTO stored FROM public.device_reading_reviews
    WHERE user_id = actor AND device_id = source_id AND session_id = session_key AND reading_id = frame_id;
  IF FOUND THEN
    IF stored.execution_id <> target_execution THEN RAISE EXCEPTION 'device_review_already_linked'; END IF;
    IF NOT EXISTS (
      SELECT FROM public.calibration_execution_drafts AS execution
      WHERE execution.id = target_execution AND execution.user_id = actor
        AND public.can_operate_instrument_scope(execution.workspace_unit_id)
    ) THEN
      RAISE EXCEPTION 'device_review_forbidden' USING ERRCODE = '42501';
    END IF;
    UPDATE public.device_reading_reviews SET replay_count = replay_count + 1
      WHERE id = stored.id RETURNING * INTO stored;
    RETURN jsonb_build_object('review', to_jsonb(stored), 'replayed', true);
  END IF;

  SELECT * INTO draft FROM public.calibration_execution_drafts
    WHERE id = target_execution AND user_id = actor AND calibration_id IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'device_review_draft_unavailable'; END IF;
  IF NOT public.can_operate_instrument_scope(draft.workspace_unit_id) THEN
    RAISE EXCEPTION 'device_review_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO STRICT instrument FROM public.instruments
    WHERE id = draft.instrument_id AND user_id = actor FOR SHARE;

  received := clock_timestamp();
  source_time := (capture->>'device_at')::timestamptz;
  bridge_time := (capture->>'received_at')::timestamptz;
  IF capture->>'quality' = 'valid' AND capture->>'quantity' = instrument.variable
    AND capture->>'role' = 'indication' THEN
    value := public.normalize_simulator_indication(capture, btrim(instrument.unit));
    IF value IS NULL THEN
      issue := 'unit';
    ELSE
      capture := jsonb_set(capture, '{normalized}', jsonb_build_object('value', value, 'unit', btrim(instrument.unit)));
    END IF;
  END IF;
  issue := coalesce(issue, public.device_indication_issue(capture, instrument));
  IF issue IS NULL THEN
    issue := CASE
      WHEN bridge_time IS NULL OR NOT isfinite(bridge_time)
        OR (source_time IS NOT NULL AND NOT isfinite(source_time)) THEN 'timestamp'
      WHEN bridge_time > received + interval '5 seconds'
        OR source_time > bridge_time + interval '5 seconds' THEN 'timestamp'
      WHEN bridge_time < received - interval '30 seconds'
        OR source_time < bridge_time - interval '15 seconds' THEN 'delayed'
    END;
  END IF;
  IF issue IS NULL AND source_time IS NOT NULL AND EXISTS (
    SELECT FROM public.device_reading_reviews previous
    WHERE previous.user_id = actor AND previous.device_id = source_id AND previous.session_id = session_key
      AND previous.device_at = source_time AND previous.reading->>'role' = capture->>'role'
      AND previous.reading->'original' = capture->'original' AND previous.status <> 'blocked'
  ) THEN issue := 'frozen'; END IF;

  IF issue IS NULL THEN
    SELECT (ordinal - 1)::integer, item INTO position, point
    FROM jsonb_array_elements(draft.payload->'points') WITH ORDINALITY AS points(item, ordinal)
    WHERE item->'indicated' = 'null'::jsonb AND jsonb_typeof(item->'reference') = 'number'
      AND item->>'phase' IN ('As Found', 'As Left')
      AND item->>'cycle' IN ('Ascendente', 'Descendente')
      AND (item->>'reference')::numeric BETWEEN instrument.range_min::numeric AND instrument.range_max::numeric
    ORDER BY abs((item->>'reference')::numeric - (capture->'normalized'->>'value')::numeric), ordinal
    LIMIT 1;
    IF NOT FOUND THEN issue := 'no_point'; END IF;
  END IF;

  INSERT INTO public.device_reading_reviews (
    user_id, execution_id, draft_version, device_id, session_id, reading_id, device_at, received_at,
    reading, point_position, suggested_point, status, reason, decided_at
  ) VALUES (
    actor, target_execution, draft.version, source_id, session_key, frame_id, source_time, received,
    capture - 'raw_payload', position, point, CASE WHEN issue IS NULL THEN 'pending' ELSE 'blocked' END,
    issue, CASE WHEN issue IS NULL THEN NULL ELSE received END
  ) RETURNING * INTO stored;

  RETURN jsonb_build_object('review', to_jsonb(stored), 'replayed', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.resolve_device_reading(review_id uuid, reject_reason text DEFAULT NULL)
RETURNS public.device_reading_reviews LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  stored public.device_reading_reviews;
  draft public.calibration_execution_drafts;
  instrument public.instruments;
  point jsonb;
  updated_point jsonb;
  issue text;
  outcome text;
BEGIN
  IF NOT public.can_operate_workspace() THEN RAISE EXCEPTION 'device_review_auth' USING ERRCODE = '42501'; END IF;
  SELECT * INTO stored FROM public.device_reading_reviews
    WHERE id = review_id AND user_id = actor FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'device_review_unavailable'; END IF;
  IF NOT EXISTS (
    SELECT FROM public.calibration_execution_drafts AS execution
    WHERE execution.id = stored.execution_id AND execution.user_id = actor
      AND public.can_operate_instrument_scope(execution.workspace_unit_id)
  ) THEN
    RAISE EXCEPTION 'device_review_forbidden' USING ERRCODE = '42501';
  END IF;
  IF stored.status <> 'pending' THEN RETURN stored; END IF;

  IF reject_reason IS NOT NULL THEN
    issue := btrim(reject_reason);
    IF length(issue) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'device_review_reason'; END IF;
    outcome := 'rejected';
  ELSE
    SELECT * INTO draft FROM public.calibration_execution_drafts
      WHERE id = stored.execution_id AND user_id = actor AND calibration_id IS NULL FOR UPDATE;
    IF NOT FOUND OR draft.version <> stored.draft_version THEN
      issue := 'draft_changed';
    ELSE
      SELECT * INTO STRICT instrument FROM public.instruments
        WHERE id = draft.instrument_id AND user_id = actor FOR SHARE;
      issue := public.device_indication_issue(stored.reading, instrument);
      point := draft.payload->'points'->stored.point_position;
      IF issue IS NULL AND (point IS DISTINCT FROM stored.suggested_point
        OR (point->>'reference')::numeric NOT BETWEEN instrument.range_min::numeric AND instrument.range_max::numeric)
        THEN issue := 'draft_changed'; END IF;
    END IF;

    IF issue IS NULL THEN
      updated_point := point || jsonb_build_object(
        'indicated', stored.reading->'normalized'->'value',
        'indication_origin', jsonb_build_object('source', left('Simulador · ' || stored.device_id, 160),
          'captured_at', coalesce(stored.device_at, stored.received_at))
      );
      UPDATE public.calibration_execution_drafts
      SET payload = jsonb_set(payload, ARRAY['points', stored.point_position::text], updated_point),
          version = version + 1, updated_at = clock_timestamp()
      WHERE id = draft.id;
    END IF;
    outcome := CASE WHEN issue IS NULL THEN 'confirmed' ELSE 'blocked' END;
  END IF;

  UPDATE public.device_reading_reviews SET status = outcome, reason = issue, decided_at = clock_timestamp()
  WHERE id = stored.id RETURNING * INTO stored;
  RETURN stored;
END;
$$;

CREATE OR REPLACE FUNCTION public.access_audited_calibration_certificate(target_certificate uuid, target_unit uuid, access_kind text)
RETURNS SETOF public.calibrations LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  certificate public.calibrations;
  actor uuid := auth.uid();
BEGIN
  IF NOT workspace_private.has_completed_workspace_profile() THEN
    RAISE EXCEPTION 'workspace_profile_incomplete' USING ERRCODE = '42501';
  END IF;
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

CREATE OR REPLACE FUNCTION public.access_calibration_certificate_edition(target_certificate uuid, target_unit uuid, target_revision integer, access_kind text)
RETURNS TABLE (payload jsonb, fingerprint text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  document public.calibration_certificate_editions;
BEGIN
  IF NOT workspace_private.has_completed_workspace_profile() THEN
    RAISE EXCEPTION 'workspace_profile_incomplete' USING ERRCODE = '42501';
  END IF;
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

CREATE OR REPLACE FUNCTION public.invalidate_reference_certificate(target_certificate UUID, invalidation_reason TEXT)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor UUID := auth.uid();
  reason TEXT := btrim(invalidation_reason);
BEGIN
  IF NOT workspace_private.has_completed_workspace_profile() THEN
    RAISE EXCEPTION 'workspace_profile_incomplete' USING ERRCODE = '42501';
  END IF;
  IF actor IS NULL OR NOT EXISTS (
    SELECT FROM public.profiles WHERE id = actor AND role = 'admin' FOR SHARE
  ) THEN
    RAISE EXCEPTION 'reference_authorization_required' USING ERRCODE = '42501';
  END IF;
  IF reason IS NULL OR char_length(reason) NOT BETWEEN 10 AND 1000 OR reason !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'reference_reason_required' USING ERRCODE = '22023';
  END IF;

  PERFORM 1
    FROM public.reference_standards AS standard
    JOIN public.reference_standard_certificates AS certificate ON certificate.standard_id = standard.id
    WHERE certificate.id = target_certificate AND certificate.user_id = actor AND standard.user_id = actor
    FOR UPDATE OF standard;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'reference_certificate_unavailable' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.reference_certificate_invalidations (certificate_id, user_id, invalidated_by, reason)
    VALUES (target_certificate, actor, actor, reason);
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_calibration_procedure_revision(target_revision UUID, expected_updated_at TIMESTAMPTZ)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor UUID := auth.uid();
BEGIN
  IF NOT workspace_private.has_completed_workspace_profile() THEN
    RAISE EXCEPTION 'workspace_profile_incomplete' USING ERRCODE = '42501';
  END IF;
  IF actor IS NULL OR NOT EXISTS (SELECT FROM public.profiles WHERE id = actor AND role = 'admin' FOR SHARE) THEN
    RAISE EXCEPTION 'procedure_authorization_required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.calibration_procedure_revisions
  SET published_at = clock_timestamp(), published_by = actor, updated_at = clock_timestamp(),
      measurement_plan = coalesce(measurement_plan, public.default_procedure_measurement_plan())
  WHERE id = target_revision AND user_id = actor AND published_at IS NULL AND updated_at = expected_updated_at;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'procedure_draft_changed' USING ERRCODE = '22023';
  END IF;
END;
$$;

DO $$
DECLARE
  relation text;
BEGIN
  FOREACH relation IN ARRAY ARRAY[
    'instruments', 'instrument_events', 'calibrations', 'calibration_execution_drafts',
    'calibration_review_events', 'device_reading_reviews', 'inventory_import_batches', 'measurement_import_batches', 'reference_standards',
    'reference_standard_certificates', 'reference_certificate_pdfs',
    'reference_certificate_invalidations', 'reference_impact_events',
    'calibration_procedures', 'calibration_procedure_revisions', 'workspace_audit_events',
    'calibration_certificate_editions', 'calibration_certificate_verification_links',
    'work_orders', 'work_order_events', 'work_order_attachments', 'instrument_nonconformities',
    'calibration_alert_policies', 'calibration_alert_deliveries', 'integration_credentials',
    'integration_requests', 'workspace_organizations', 'workspace_units', 'workspace_unit_members'
  ] LOOP
    EXECUTE format('CREATE POLICY workspace_profile_complete ON public.%I AS RESTRICTIVE FOR ALL TO authenticated
      USING ((SELECT workspace_private.has_completed_workspace_profile()))
      WITH CHECK ((SELECT workspace_private.has_completed_workspace_profile()))', relation);
  END LOOP;
END;
$$;

COMMIT;
