BEGIN;

ALTER TABLE public.workspace_owner_bootstrap
  ALTER COLUMN organization_name DROP NOT NULL,
  ALTER COLUMN unit_name DROP NOT NULL;

-- The optional labels remain in the signature for callers from earlier releases.
CREATE OR REPLACE FUNCTION public.prepare_workspace_owner_bootstrap(
  owner_email text, organization_label text DEFAULT NULL, unit_label text DEFAULT NULL,
  activation_token uuid DEFAULT NULL, request_reissue_id uuid DEFAULT NULL
)
RETURNS TABLE (status text, account_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  existing public.workspace_owner_bootstrap;
  email_address text := lower(btrim(owner_email));
  now_at timestamptz;
BEGIN
  IF email_address IS NULL OR char_length(email_address) > 254
    OR email_address !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' OR activation_token IS NULL THEN
    RAISE EXCEPTION 'workspace_bootstrap_invalid' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('calibsys.workspace_owner_bootstrap', 0));
  SELECT * INTO existing FROM public.workspace_owner_bootstrap WHERE singleton;
  IF existing.completed_at IS NOT NULL THEN
    RETURN QUERY SELECT 'already_initialized'::text, NULL::uuid;
    RETURN;
  END IF;
  IF existing.singleton IS NULL AND EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = email_address) THEN
    RETURN QUERY SELECT 'existing_accounts'::text, NULL::uuid;
    RETURN;
  END IF;
  IF existing.singleton IS NOT NULL AND existing.email IS DISTINCT FROM email_address THEN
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
    singleton, email, token_hash, requested_at, expires_at, reissue_id
  )
  VALUES (true, email_address, sha256(convert_to(activation_token::text, 'UTF8')),
    now_at, now_at + interval '24 hours', request_reissue_id)
  ON CONFLICT (singleton) DO UPDATE SET token_hash = EXCLUDED.token_hash, requested_at = EXCLUDED.requested_at,
    expires_at = EXCLUDED.expires_at, reissue_id = coalesce(EXCLUDED.reissue_id, workspace_owner_bootstrap.reissue_id), sent_at = NULL;
  RETURN QUERY SELECT 'send'::text, existing.auth_account_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_workspace_owner_bootstrap(activation_token uuid)
RETURNS TABLE (email text, organization_name text, unit_name text, expires_at timestamptz, auth_account_id uuid, verification_type text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT b.email, b.organization_name, b.unit_name, b.expires_at, b.auth_account_id, b.verification_type
  FROM public.workspace_owner_bootstrap b
  WHERE b.token_hash = sha256(convert_to(activation_token::text, 'UTF8'))
    AND b.completed_at IS NULL AND b.expires_at > statement_timestamp()
    AND b.auth_account_id IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.complete_workspace_owner_bootstrap(activation_token uuid, target_account uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  setup public.workspace_owner_bootstrap;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('calibsys.workspace_owner_bootstrap', 0));
  SELECT * INTO setup FROM public.workspace_owner_bootstrap
  WHERE token_hash = sha256(convert_to(activation_token::text, 'UTF8')) FOR UPDATE;
  IF NOT FOUND OR setup.completed_at IS NOT NULL OR setup.expires_at <= clock_timestamp()
    OR setup.auth_account_id IS DISTINCT FROM target_account
    OR NOT EXISTS (
      SELECT 1 FROM auth.users WHERE id = target_account AND lower(email) = setup.email AND email_confirmed_at IS NOT NULL
    ) THEN
    RAISE EXCEPTION 'workspace_bootstrap_unavailable' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.profiles (id, role) VALUES (target_account, 'admin')
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role;
  UPDATE public.workspace_owner_bootstrap SET completed_at = clock_timestamp() WHERE singleton;

  RETURN target_account;
END;
$$;

COMMIT;
