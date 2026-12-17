BEGIN;

CREATE TEMP TABLE accounts (key text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), role text NOT NULL);
INSERT INTO accounts (key, role)
VALUES ('owner', 'admin'), ('foreign', 'admin'), ('manager', 'user'), ('member', 'user'), ('outside', 'user');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, role, 'Perfil de teste', 'Cargo de teste' FROM accounts;
GRANT SELECT ON accounts TO authenticated;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner_id uuid := (SELECT id FROM accounts WHERE key = 'owner');
  foreign_id uuid := (SELECT id FROM accounts WHERE key = 'foreign');
  manager_id uuid := (SELECT id FROM accounts WHERE key = 'manager');
  member_id uuid := (SELECT id FROM accounts WHERE key = 'member');
  outside_id uuid := (SELECT id FROM accounts WHERE key = 'outside');
  first_unit uuid;
  second_unit uuid;
  foreign_unit uuid;
  organization_id uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  first_unit := public.create_workspace_organization('Empresa A', 'Unidade A1');
  organization_id := (SELECT u.organization_id FROM public.workspace_units u WHERE u.id = first_unit);
  second_unit := public.create_workspace_unit(organization_id, 'Unidade A2');
  PERFORM public.invite_workspace_unit_member(first_unit, manager_id, 'admin');

  PERFORM set_config('request.jwt.claim.sub', foreign_id::text, true);
  foreign_unit := public.create_workspace_organization('Empresa B', 'Unidade B1');
  IF (SELECT count(*) FROM public.workspace_units) <> 1 THEN
    RAISE EXCEPTION 'Another organization is visible to the foreign administrator';
  END IF;
  BEGIN
    PERFORM public.create_workspace_unit(organization_id, 'Unidade externa');
    RAISE EXCEPTION 'Another organization was editable';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', outside_id::text, true);
  IF EXISTS (SELECT FROM public.workspace_organizations) OR EXISTS (SELECT FROM public.workspace_units) THEN
    RAISE EXCEPTION 'A user without invitations can see an organization';
  END IF;
  BEGIN
    PERFORM public.accept_workspace_unit_invitation(first_unit);
    RAISE EXCEPTION 'An invitation was accepted by an account not on it';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  IF (SELECT count(*) FROM public.workspace_units) <> 1 OR EXISTS (
    SELECT FROM public.workspace_units WHERE id IN (second_unit, foreign_unit)
  ) THEN
    RAISE EXCEPTION 'The invitation exposed units other than its target';
  END IF;
  BEGIN
    PERFORM public.invite_workspace_unit_member(first_unit, member_id, 'viewer');
    RAISE EXCEPTION 'A pending administrator could invite';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public.accept_workspace_unit_invitation(first_unit);
  PERFORM public.accept_workspace_unit_invitation(first_unit);

  BEGIN
    PERFORM public.invite_workspace_unit_member(first_unit, member_id, 'admin');
    RAISE EXCEPTION 'Unit administrator could appoint another administrator';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.invite_workspace_unit_member(second_unit, member_id, 'viewer');
    RAISE EXCEPTION 'Unit administrator could invite to another unit';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM public.invite_workspace_unit_member(first_unit, member_id, 'technician');
  PERFORM set_config('request.jwt.claim.sub', member_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(first_unit);
  IF (SELECT count(*) FROM public.workspace_unit_members) <> 1 OR NOT EXISTS (
    SELECT FROM public.workspace_unit_members WHERE unit_id = first_unit AND account_id = member_id
      AND accepted_at IS NOT NULL AND role = 'technician'
  ) THEN
    RAISE EXCEPTION 'Active technician membership missing or member list exposed';
  END IF;
  BEGIN
    UPDATE public.workspace_unit_members SET role = 'admin' WHERE account_id = member_id;
    RAISE EXCEPTION 'Member could change own role';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  PERFORM public.revoke_workspace_unit_member(first_unit, member_id);
  PERFORM set_config('request.jwt.claim.sub', member_id::text, true);
  IF EXISTS (SELECT FROM public.workspace_units) THEN
    RAISE EXCEPTION 'A revoked member can still see a unit';
  END IF;
END;
$$;

ROLLBACK;
