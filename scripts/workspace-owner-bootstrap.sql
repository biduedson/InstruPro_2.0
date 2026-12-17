BEGIN;

-- Generate and reuse test identifiers across role changes in this transaction.
DO $$
BEGIN
  PERFORM set_config('test.owner_bootstrap_token', gen_random_uuid()::text, true);
  PERFORM set_config('test.owner_bootstrap_account', gen_random_uuid()::text, true);
  PERFORM set_config('test.owner_bootstrap_existing_account', gen_random_uuid()::text, true);
END;
$$;

INSERT INTO auth.users (id, email, email_confirmed_at)
VALUES (current_setting('test.owner_bootstrap_existing_account')::uuid, 'existing-bootstrap@example.test', clock_timestamp());

SET LOCAL ROLE service_role;
DO $$
BEGIN
  IF (SELECT status FROM public.prepare_workspace_owner_bootstrap(
    'existing-bootstrap@example.test', activation_token => gen_random_uuid()
  )) IS DISTINCT FROM 'existing_accounts' THEN
    RAISE EXCEPTION 'An existing account can be selected by the automatic bootstrap';
  END IF;
END;
$$;
RESET ROLE;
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
    'first-bootstrap@example.test', activation_token => current_setting('test.owner_bootstrap_token')::uuid
  )) IS DISTINCT FROM 'send' THEN
    RAISE EXCEPTION 'An unrelated auth account prevented the initial administrator invitation';
  END IF;

  IF (SELECT status FROM public.prepare_workspace_owner_bootstrap(
    'first-bootstrap@example.test', activation_token => gen_random_uuid()
  )) IS DISTINCT FROM 'recent_attempt' THEN
    RAISE EXCEPTION 'Concurrent startup was allowed to generate a second invitation';
  END IF;
END;
$$;
RESET ROLE;

INSERT INTO auth.users (id, email)
VALUES (current_setting('test.owner_bootstrap_account')::uuid, 'first-bootstrap@example.test');

SET LOCAL ROLE service_role;
DO $$
DECLARE
  token uuid := current_setting('test.owner_bootstrap_token')::uuid;
  account uuid := current_setting('test.owner_bootstrap_account')::uuid;
BEGIN
  IF NOT public.attach_workspace_owner_bootstrap_account(token, account, 'invite')
    OR NOT public.mark_workspace_owner_bootstrap_sent(token) THEN
    RAISE EXCEPTION 'Could not attach or acknowledge the initial authentication link';
  END IF;
  IF (SELECT status FROM public.prepare_workspace_owner_bootstrap(
    'first-bootstrap@example.test', activation_token => gen_random_uuid()
  )) IS DISTINCT FROM 'already_sent' THEN
    RAISE EXCEPTION 'The same installation sent another invitation';
  END IF;
  IF (SELECT status FROM public.prepare_workspace_owner_bootstrap(
    'other-bootstrap@example.test', activation_token => gen_random_uuid()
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

UPDATE auth.users SET email_confirmed_at = clock_timestamp() WHERE id = current_setting('test.owner_bootstrap_account')::uuid;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  token uuid := current_setting('test.owner_bootstrap_token')::uuid;
  account uuid := current_setting('test.owner_bootstrap_account')::uuid;
BEGIN
  BEGIN
    PERFORM public.complete_workspace_owner_bootstrap(token, gen_random_uuid());
    RAISE EXCEPTION 'Another account completed first installation';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF public.complete_workspace_owner_bootstrap(token, account) IS DISTINCT FROM account THEN
    RAISE EXCEPTION 'The verified recipient could not complete first installation';
  END IF;
  BEGIN
    PERFORM public.complete_workspace_owner_bootstrap(token, account);
    RAISE EXCEPTION 'Initial activation was accepted twice';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF (SELECT status FROM public.prepare_workspace_owner_bootstrap(
    'first-bootstrap@example.test', activation_token => gen_random_uuid(), request_reissue_id => gen_random_uuid()
  )) IS DISTINCT FROM 'already_initialized' THEN
    RAISE EXCEPTION 'Another deploy could restart completed setup';
  END IF;
END;
$$;
RESET ROLE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.workspace_organizations) OR EXISTS (SELECT 1 FROM public.workspace_units) THEN
    RAISE EXCEPTION 'Activation created a company or unit before the administrator chose the names';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = current_setting('test.owner_bootstrap_account')::uuid AND role = 'admin'
  ) OR EXISTS (SELECT 1 FROM public.profiles WHERE id = current_setting('test.owner_bootstrap_existing_account')::uuid AND role = 'admin') THEN
    RAISE EXCEPTION 'Initial activation assigned administration to the wrong account';
  END IF;
END;
$$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  unit_key uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', current_setting('test.owner_bootstrap_existing_account'), true);
  BEGIN
    PERFORM public.create_workspace_organization('Empresa não autorizada', 'Primeira unidade');
    RAISE EXCEPTION 'An existing ordinary account created a company';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', current_setting('test.owner_bootstrap_account'), true);
  BEGIN
    PERFORM public.create_workspace_organization('Empresa sem perfil', 'Primeira unidade');
    RAISE EXCEPTION 'Administrator created a company without completing their profile';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  UPDATE public.profiles SET display_name = 'Administrador fictício', job_title = 'Cargo de teste'
    WHERE id = auth.uid();
  unit_key := public.create_workspace_organization('Empresa escolhida', 'Primeira unidade');
  IF NOT EXISTS (
    SELECT 1 FROM public.workspace_units AS unit
    JOIN public.workspace_organizations AS organization ON organization.id = unit.organization_id
    WHERE unit.id = unit_key AND organization.name = 'Empresa escolhida' AND unit.name = 'Primeira unidade'
  ) THEN
    RAISE EXCEPTION 'The administrator could not create the company and unit after activation';
  END IF;
END;
$$;

ROLLBACK;
