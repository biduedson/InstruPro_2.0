BEGIN;

CREATE TABLE public.workspace_owner_bootstrap (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  email text NOT NULL,
  organization_name text NOT NULL,
  unit_name text NOT NULL,
  token_hash bytea NOT NULL CHECK (octet_length(token_hash) = 32),
  requested_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  reissue_id uuid,
  auth_account_id uuid,
  verification_type text NOT NULL DEFAULT 'invite' CHECK (verification_type IN ('invite', 'recovery')),
  sent_at timestamptz,
  completed_at timestamptz
);

ALTER TABLE public.workspace_owner_bootstrap ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workspace_owner_bootstrap FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.prepare_workspace_owner_bootstrap(
  owner_email text, organization_label text, unit_label text, activation_token uuid, request_reissue_id uuid DEFAULT NULL
)
RETURNS TABLE (status text, account_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  existing public.workspace_owner_bootstrap;
  email_address text := lower(btrim(owner_email));
  company_name text := btrim(organization_label);
  first_unit text := btrim(unit_label);
  now_at timestamptz;
BEGIN
  IF email_address IS NULL OR char_length(email_address) > 254 OR email_address !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    OR company_name IS NULL OR char_length(company_name) NOT BETWEEN 1 AND 120
    OR first_unit IS NULL OR char_length(first_unit) NOT BETWEEN 1 AND 120 OR activation_token IS NULL THEN
    RAISE EXCEPTION 'workspace_bootstrap_invalid' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('calibsys.workspace_owner_bootstrap', 0));
  SELECT * INTO existing FROM public.workspace_owner_bootstrap WHERE singleton;
  IF existing.completed_at IS NOT NULL OR EXISTS (SELECT 1 FROM public.workspace_organizations) THEN
    RETURN QUERY SELECT 'already_initialized'::text, NULL::uuid;
    RETURN;
  END IF;
  IF existing.singleton IS NULL AND (EXISTS (SELECT 1 FROM auth.users) OR EXISTS (SELECT 1 FROM public.profiles)) THEN
    RETURN QUERY SELECT 'existing_accounts'::text, NULL::uuid;
    RETURN;
  END IF;
  IF existing.singleton IS NOT NULL AND (existing.email, existing.organization_name, existing.unit_name)
      IS DISTINCT FROM (email_address, company_name, first_unit) THEN
    RETURN QUERY SELECT 'configuration_changed'::text, NULL::uuid;
    RETURN;
  END IF;
  IF existing.sent_at IS NOT NULL AND (request_reissue_id IS NULL OR request_reissue_id = existing.reissue_id) THEN
    RETURN QUERY SELECT 'already_sent'::text, NULL::uuid;
    RETURN;
  END IF;

  now_at := clock_timestamp();
  IF existing.requested_at > now_at - interval '1 minute' THEN
    RETURN QUERY SELECT 'recent_attempt'::text, NULL::uuid;
    RETURN;
  END IF;

  INSERT INTO public.workspace_owner_bootstrap (
    singleton, email, organization_name, unit_name, token_hash, requested_at, expires_at, reissue_id
  )
  VALUES (true, email_address, company_name, first_unit, sha256(convert_to(activation_token::text, 'UTF8')),
    now_at, now_at + interval '24 hours', request_reissue_id)
  ON CONFLICT (singleton) DO UPDATE SET token_hash = EXCLUDED.token_hash, requested_at = EXCLUDED.requested_at,
    expires_at = EXCLUDED.expires_at, reissue_id = coalesce(EXCLUDED.reissue_id, workspace_owner_bootstrap.reissue_id), sent_at = NULL;
  RETURN QUERY SELECT 'send'::text, existing.auth_account_id;
END;
$$;

CREATE FUNCTION public.attach_workspace_owner_bootstrap_account(activation_token uuid, target_account uuid, auth_flow text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.workspace_owner_bootstrap AS bootstrap
  SET auth_account_id = target_account, verification_type = auth_flow
  FROM auth.users AS account
  WHERE account.id = target_account AND lower(account.email) = bootstrap.email
    AND bootstrap.token_hash = sha256(convert_to(activation_token::text, 'UTF8'))
    AND bootstrap.expires_at > clock_timestamp() AND bootstrap.completed_at IS NULL
    AND (bootstrap.auth_account_id = target_account
      OR (bootstrap.auth_account_id IS NULL AND auth_flow = 'invite' AND account.email_confirmed_at IS NULL));
  RETURN FOUND;
END;
$$;

CREATE FUNCTION public.mark_workspace_owner_bootstrap_sent(activation_token uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.workspace_owner_bootstrap SET sent_at = clock_timestamp()
  WHERE token_hash = sha256(convert_to(activation_token::text, 'UTF8')) AND auth_account_id IS NOT NULL;
  RETURN FOUND;
END;
$$;

CREATE FUNCTION public.get_workspace_owner_bootstrap(activation_token uuid)
RETURNS TABLE (email text, organization_name text, unit_name text, expires_at timestamptz, auth_account_id uuid, verification_type text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT b.email, b.organization_name, b.unit_name, b.expires_at, b.auth_account_id, b.verification_type
  FROM public.workspace_owner_bootstrap b
  WHERE b.token_hash = sha256(convert_to(activation_token::text, 'UTF8'))
    AND b.completed_at IS NULL AND b.expires_at > statement_timestamp()
    AND b.auth_account_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.workspace_organizations);
$$;

CREATE FUNCTION public.complete_workspace_owner_bootstrap(activation_token uuid, target_account uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  setup public.workspace_owner_bootstrap;
  organization_id uuid;
  unit_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('calibsys.workspace_owner_bootstrap', 0));
  LOCK TABLE public.workspace_organizations IN SHARE ROW EXCLUSIVE MODE;
  SELECT * INTO setup FROM public.workspace_owner_bootstrap
  WHERE token_hash = sha256(convert_to(activation_token::text, 'UTF8')) FOR UPDATE;
  IF NOT FOUND OR setup.completed_at IS NOT NULL OR setup.expires_at <= clock_timestamp()
    OR setup.auth_account_id IS DISTINCT FROM target_account OR EXISTS (SELECT 1 FROM public.workspace_organizations)
    OR NOT EXISTS (
      SELECT 1 FROM auth.users WHERE id = target_account AND lower(email) = setup.email AND email_confirmed_at IS NOT NULL
    ) THEN
    RAISE EXCEPTION 'workspace_bootstrap_unavailable' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.profiles (id, role) VALUES (target_account, 'admin')
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role;
  INSERT INTO public.workspace_organizations (name, created_by)
  VALUES (setup.organization_name, target_account) RETURNING id INTO organization_id;
  INSERT INTO public.workspace_units (organization_id, name)
  VALUES (organization_id, setup.unit_name) RETURNING id INTO unit_id;
  UPDATE public.workspace_owner_bootstrap SET completed_at = clock_timestamp() WHERE singleton;

  RETURN unit_id;
END;
$$;

REVOKE ALL ON FUNCTION public.prepare_workspace_owner_bootstrap(text, text, text, uuid, uuid),
  public.attach_workspace_owner_bootstrap_account(uuid, uuid, text), public.mark_workspace_owner_bootstrap_sent(uuid),
  public.get_workspace_owner_bootstrap(uuid), public.complete_workspace_owner_bootstrap(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_workspace_owner_bootstrap(text, text, text, uuid, uuid),
  public.attach_workspace_owner_bootstrap_account(uuid, uuid, text), public.mark_workspace_owner_bootstrap_sent(uuid),
  public.get_workspace_owner_bootstrap(uuid), public.complete_workspace_owner_bootstrap(uuid, uuid) TO service_role;

COMMIT;
