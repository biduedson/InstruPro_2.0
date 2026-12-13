BEGIN;

CREATE TABLE public.integration_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_unit_id uuid NOT NULL REFERENCES public.workspace_units(id),
  label text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 80),
  token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  scopes text[] NOT NULL CHECK (cardinality(scopes) BETWEEN 1 AND 3
    AND array_position(scopes, NULL) IS NULL
    AND scopes <@ ARRAY['instrumentos:read', 'calibracoes:read', 'ordens-servico:read']),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  quota_window timestamptz,
  window_count integer NOT NULL DEFAULT 0 CHECK (window_count BETWEEN 0 AND 60),
  UNIQUE (id, workspace_unit_id)
);

CREATE INDEX integration_credentials_unit ON public.integration_credentials (workspace_unit_id, created_at DESC);

CREATE TABLE public.integration_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_unit_id uuid NOT NULL,
  credential_id uuid NOT NULL,
  resource text NOT NULL CHECK (resource IN ('instrumentos', 'calibracoes', 'ordens-servico')),
  status integer NOT NULL CHECK (status IN (200, 403, 429)),
  records_returned integer NOT NULL DEFAULT 0 CHECK (records_returned BETWEEN 0 AND 100),
  requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT integration_requests_credential_fkey FOREIGN KEY (credential_id, workspace_unit_id)
    REFERENCES public.integration_credentials(id, workspace_unit_id)
);

CREATE INDEX integration_requests_unit ON public.integration_requests (workspace_unit_id, requested_at DESC, id);
CREATE INDEX integration_requests_blocked ON public.integration_requests (credential_id, requested_at DESC) WHERE status = 429;
CREATE INDEX instruments_integration_page ON public.instruments (workspace_unit_id, id);
CREATE INDEX calibrations_integration_page ON public.calibrations (workspace_unit_id, id) WHERE review_state = 'released';
CREATE INDEX work_orders_integration_page ON public.work_orders (workspace_unit_id, id);

ALTER TABLE public.integration_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.integration_credentials, public.integration_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, workspace_unit_id, label, scopes, created_at, expires_at, revoked_at)
  ON public.integration_credentials TO authenticated;
GRANT SELECT ON public.integration_requests TO authenticated;
CREATE POLICY integration_credentials_unit_read ON public.integration_credentials FOR SELECT TO authenticated
  USING (workspace_private.manages_unit(workspace_unit_id, false));
CREATE POLICY integration_requests_unit_read ON public.integration_requests FOR SELECT TO authenticated
  USING (workspace_private.manages_unit(workspace_unit_id, false));

CREATE FUNCTION public.create_integration_credential(
  target_unit uuid, credential_label text, hash_hex text, permissions text[], valid_days integer
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  new_id uuid;
BEGIN
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'integration_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.workspace_units WHERE id = target_unit FOR NO KEY UPDATE;
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'integration_forbidden' USING ERRCODE = '42501';
  END IF;
  IF hash_hex IS NULL OR hash_hex !~ '^[0-9a-f]{64}$' OR valid_days IS NULL OR valid_days NOT BETWEEN 1 AND 180
    OR permissions IS NULL OR cardinality(permissions) NOT BETWEEN 1 AND 3 OR array_position(permissions, NULL) IS NOT NULL
    OR NOT permissions <@ ARRAY['instrumentos:read', 'calibracoes:read', 'ordens-servico:read'] THEN
    RAISE EXCEPTION 'integration_invalid_credential' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.integration_credentials (workspace_unit_id, label, token_hash, scopes, created_by, expires_at)
  VALUES (target_unit, btrim(credential_label), decode(hash_hex, 'hex'), ARRAY(SELECT DISTINCT unnest(permissions)),
    auth.uid(), clock_timestamp() + valid_days * interval '24 hours')
  RETURNING id INTO new_id;
  PERFORM workspace_private.append_workspace_audit(target_unit, 'integration_credential_changed', new_id, NULL,
    jsonb_build_object('state', 'active'), jsonb_build_object('label', btrim(credential_label), 'scopes', permissions));
  RETURN new_id;
END;
$$;

CREATE FUNCTION public.revoke_integration_credential(target_unit uuid, target_credential uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  credential_label text;
BEGIN
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'integration_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.workspace_units WHERE id = target_unit FOR NO KEY UPDATE;
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'integration_forbidden' USING ERRCODE = '42501';
  END IF;
  UPDATE public.integration_credentials SET revoked_at = clock_timestamp()
    WHERE id = target_credential AND workspace_unit_id = target_unit AND revoked_at IS NULL
    RETURNING label INTO credential_label;
  IF FOUND THEN
    PERFORM workspace_private.append_workspace_audit(target_unit, 'integration_credential_changed', target_credential,
      jsonb_build_object('state', 'active'), jsonb_build_object('state', 'revoked'), jsonb_build_object('label', credential_label));
  END IF;
END;
$$;

CREATE FUNCTION workspace_private.integration_page_v1(target_unit uuid, resource_name text, after_id uuid, fetch_limit integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  items jsonb;
BEGIN
  CASE resource_name
    WHEN 'instrumentos' THEN
      SELECT jsonb_agg(to_jsonb(page) ORDER BY page.id) INTO items FROM (
        SELECT id, tag, description, area, manufacturer, model, variable, unit, operational_status,
          last_calibration, next_calibration, last_result
        FROM public.instruments
        WHERE workspace_unit_id = target_unit AND (after_id IS NULL OR id > after_id)
        ORDER BY id LIMIT fetch_limit
      ) AS page;
    WHEN 'calibracoes' THEN
      SELECT jsonb_agg(to_jsonb(page) ORDER BY page.id) INTO items FROM (
        SELECT id, instrument_id, certificate_number, execution_date, result, max_error
        FROM public.calibrations
        WHERE workspace_unit_id = target_unit AND review_state = 'released' AND (after_id IS NULL OR id > after_id)
        ORDER BY id LIMIT fetch_limit
      ) AS page;
    WHEN 'ordens-servico' THEN
      SELECT jsonb_agg(to_jsonb(page) ORDER BY page.id) INTO items FROM (
        SELECT id, number, instrument_id, title, priority, due_on, state, calibration_id
        FROM public.work_orders
        WHERE workspace_unit_id = target_unit AND (after_id IS NULL OR id > after_id)
        ORDER BY id LIMIT fetch_limit
      ) AS page;
  END CASE;
  RETURN coalesce(items, '[]'::jsonb);
END;
$$;

CREATE FUNCTION public.read_integration_v1(bearer text, resource_name text, after_id uuid DEFAULT NULL, page_limit integer DEFAULT 25)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  credential public.integration_credentials;
  received_at timestamptz;
  current_window timestamptz;
  request_key uuid;
  items jsonb;
  next_cursor text;
  response_status integer := 200;
BEGIN
  IF bearer IS NULL OR char_length(bearer) <> 50 OR bearer !~ '^cal_v1_[A-Za-z0-9_-]{43}$' THEN
    RETURN jsonb_build_object('status', 401);
  END IF;
  -- The credential row serializes consumption of the quota and revocation.
  SELECT * INTO credential FROM public.integration_credentials
    WHERE token_hash = sha256(convert_to(bearer, 'UTF8')) FOR UPDATE;
  received_at := clock_timestamp();
  IF NOT FOUND OR credential.revoked_at IS NOT NULL OR credential.expires_at <= received_at THEN
    RETURN jsonb_build_object('status', 401);
  END IF;
  IF resource_name IS NULL OR resource_name NOT IN ('instrumentos', 'calibracoes', 'ordens-servico')
    OR page_limit IS NULL OR page_limit NOT BETWEEN 1 AND 100 THEN
    RETURN jsonb_build_object('status', 400);
  END IF;

  current_window := date_trunc('minute', received_at);
  IF credential.quota_window = current_window AND credential.window_count >= 60 THEN
    SELECT id INTO request_key FROM public.integration_requests
      WHERE credential_id = credential.id AND status = 429 AND requested_at >= current_window
      ORDER BY requested_at DESC LIMIT 1;
    IF NOT FOUND THEN
      INSERT INTO public.integration_requests (workspace_unit_id, credential_id, resource, status, requested_at)
      VALUES (credential.workspace_unit_id, credential.id, resource_name, 429, received_at) RETURNING id INTO request_key;
    END IF;
    RETURN jsonb_build_object('status', 429, 'request_id', request_key,
      'retry_after', greatest(1, ceil(extract(epoch FROM current_window + interval '1 minute' - received_at))::integer));
  END IF;
  UPDATE public.integration_credentials
    SET quota_window = current_window,
      window_count = CASE WHEN credential.quota_window = current_window THEN credential.window_count + 1 ELSE 1 END
    WHERE id = credential.id;

  IF resource_name || ':read' = ANY(credential.scopes) THEN
    items := workspace_private.integration_page_v1(credential.workspace_unit_id, resource_name, after_id, page_limit + 1);
    IF jsonb_array_length(items) > page_limit THEN
      next_cursor := items -> (page_limit - 1) ->> 'id';
      items := items - page_limit;
    END IF;
  ELSE
    items := '[]'::jsonb;
    response_status := 403;
  END IF;

  INSERT INTO public.integration_requests (workspace_unit_id, credential_id, resource, status, records_returned, requested_at)
  VALUES (credential.workspace_unit_id, credential.id, resource_name, response_status, jsonb_array_length(items), received_at)
  RETURNING id INTO request_key;
  RETURN jsonb_build_object('status', response_status, 'request_id', request_key, 'items', items, 'next_cursor', next_cursor);
END;
$$;

ALTER TABLE public.workspace_audit_events
  DROP CONSTRAINT workspace_audit_events_event_kind_check,
  ADD CONSTRAINT workspace_audit_events_event_kind_check CHECK (event_kind IN (
    'unit_review_policy_changed', 'unit_access_changed', 'instrument_critical_change',
    'calibration_certificate_opened', 'calibration_certificate_print_requested', 'calibration_certificate_signed',
    'calibration_certificate_verification_changed', 'reference_pdf_download_requested', 'report_export_prepared', 'report_print_requested',
    'reference_certificate_invalidated', 'procedure_published',
    'unit_nonconformity_policy_changed', 'instrument_nonconformity_opened', 'nonconformity_impact_updated',
    'nonconformity_treatment_saved', 'instrument_nonconformity_closed', 'integration_credential_changed'
  ));

REVOKE ALL ON FUNCTION workspace_private.integration_page_v1(uuid, text, uuid, integer),
  public.create_integration_credential(uuid, text, text, text[], integer),
  public.revoke_integration_credential(uuid, uuid), public.read_integration_v1(text, text, uuid, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_integration_credential(uuid, text, text, text[], integer),
  public.revoke_integration_credential(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.read_integration_v1(text, text, uuid, integer) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
