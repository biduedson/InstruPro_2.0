BEGIN;

SAVEPOINT existing_account;
INSERT INTO auth.users (id, email, email_confirmed_at)
VALUES ('f4858548-b343-4ba4-88dd-522581460c42', 'existing-bootstrap@example.test', clock_timestamp());

SET LOCAL ROLE service_role;
DO $$
BEGIN
  IF (SELECT status FROM public.prepare_workspace_owner_bootstrap(
    'existing-bootstrap@example.test', 'Empresa teste', 'Primeira unidade', gen_random_uuid()
  )) IS DISTINCT FROM 'existing_accounts' THEN
    RAISE EXCEPTION 'An existing account can be selected by the automatic bootstrap';
  END IF;
END;
$$;
ROLLBACK TO SAVEPOINT existing_account;

DO $$
BEGIN
  IF has_function_privilege('authenticated', 'public.prepare_workspace_owner_bootstrap(text,text,text,uuid,uuid)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.get_workspace_owner_bootstrap(uuid)', 'EXECUTE')
    OR has_function_privilege('authenticated', 'public.complete_workspace_owner_bootstrap(uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Application users can call privileged bootstrap operations';
  END IF;
END;
$$;

SET LOCAL ROLE service_role;
DO $$
BEGIN
  IF (SELECT status FROM public.prepare_workspace_owner_bootstrap(
    'first-bootstrap@example.test', 'Empresa teste', 'Primeira unidade', 'af5182ec-ce1d-4977-aedb-642493596a80'
  )) IS DISTINCT FROM 'send' THEN
    RAISE EXCEPTION 'A clean installation did not reserve its first invitation';
  END IF;

  IF (SELECT status FROM public.prepare_workspace_owner_bootstrap(
    'first-bootstrap@example.test', 'Empresa teste', 'Primeira unidade', gen_random_uuid()
  )) IS DISTINCT FROM 'recent_attempt' THEN
    RAISE EXCEPTION 'Concurrent startup was allowed to generate a second invitation';
  END IF;
END;
$$;
RESET ROLE;

INSERT INTO auth.users (id, email)
VALUES ('af5182ec-ce1d-4977-aedb-642493596a81', 'first-bootstrap@example.test');

SET LOCAL ROLE service_role;
DO $$
DECLARE
  token uuid := 'af5182ec-ce1d-4977-aedb-642493596a80';
  account uuid := 'af5182ec-ce1d-4977-aedb-642493596a81';
BEGIN
  IF NOT public.attach_workspace_owner_bootstrap_account(token, account, 'invite')
    OR NOT public.mark_workspace_owner_bootstrap_sent(token) THEN
    RAISE EXCEPTION 'Could not attach or acknowledge the initial authentication link';
  END IF;
  IF (SELECT status FROM public.prepare_workspace_owner_bootstrap(
    'first-bootstrap@example.test', 'Empresa teste', 'Primeira unidade', gen_random_uuid()
  )) IS DISTINCT FROM 'already_sent' THEN
    RAISE EXCEPTION 'The same installation sent another invitation';
  END IF;
  IF (SELECT status FROM public.prepare_workspace_owner_bootstrap(
    'other-bootstrap@example.test', 'Empresa teste', 'Primeira unidade', gen_random_uuid()
  )) IS DISTINCT FROM 'configuration_changed' THEN
    RAISE EXCEPTION 'Changing the email redirected a pending invitation';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.get_workspace_owner_bootstrap(token) WHERE auth_account_id = account) THEN
    RAISE EXCEPTION 'The initial invitation does not identify its account';
  END IF;
  BEGIN
    PERFORM public.complete_workspace_owner_bootstrap(token, account);
    RAISE EXCEPTION 'An unconfirmed account completed first installation';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;
RESET ROLE;

UPDATE auth.users SET email_confirmed_at = clock_timestamp() WHERE id = 'af5182ec-ce1d-4977-aedb-642493596a81';

SET LOCAL ROLE service_role;
DO $$
DECLARE
  token uuid := 'af5182ec-ce1d-4977-aedb-642493596a80';
  account uuid := 'af5182ec-ce1d-4977-aedb-642493596a81';
BEGIN
  BEGIN
    PERFORM public.complete_workspace_owner_bootstrap(token, gen_random_uuid());
    RAISE EXCEPTION 'Another account completed first installation';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF public.complete_workspace_owner_bootstrap(token, account) IS NULL THEN
    RAISE EXCEPTION 'The verified recipient could not complete first installation';
  END IF;
  BEGIN
    PERFORM public.complete_workspace_owner_bootstrap(token, account);
    RAISE EXCEPTION 'Initial activation was accepted twice';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF (SELECT status FROM public.prepare_workspace_owner_bootstrap(
    'first-bootstrap@example.test', 'Empresa teste', 'Primeira unidade', gen_random_uuid(), gen_random_uuid()
  )) IS DISTINCT FROM 'already_initialized' THEN
    RAISE EXCEPTION 'Another deploy could restart completed setup';
  END IF;
END;
$$;
RESET ROLE;

DO $$
DECLARE
  account uuid := 'af5182ec-ce1d-4977-aedb-642493596a81';
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.workspace_organizations AS organization
    JOIN public.workspace_units AS unit ON unit.organization_id = organization.id
    JOIN public.profiles AS profile ON profile.id = organization.created_by
    WHERE organization.created_by = account AND profile.role = 'admin' AND unit.name = 'Primeira unidade'
  ) THEN
    RAISE EXCEPTION 'Owner, organization and first unit were not committed together';
  END IF;
END;
$$;

ROLLBACK;
