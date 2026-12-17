BEGIN;

CREATE TEMP TABLE invitation_accounts (
  label text PRIMARY KEY, account_id uuid NOT NULL DEFAULT gen_random_uuid(), email text NOT NULL
);
INSERT INTO invitation_accounts (label, email) VALUES
  ('owner', 'owner-invite@example.test'), ('manager', 'manager-invite@example.test'),
  ('recipient', 'recipient-invite@example.test'), ('other', 'other-invite@example.test'),
  ('unconfirmed', 'unconfirmed-invite@example.test'), ('new', 'new-invite@example.test');

INSERT INTO public.profiles (id, role, display_name, job_title) SELECT account_id, CASE WHEN label = 'owner' THEN 'admin' ELSE 'user' END, 'Perfil de teste', 'Cargo de teste' FROM invitation_accounts WHERE label <> 'new';
INSERT INTO auth.users (id, email, email_confirmed_at)
SELECT account_id, email, CASE WHEN label <> 'unconfirmed' THEN clock_timestamp() END
FROM invitation_accounts;

CREATE TEMP TABLE expiry_fixture (invitation_id uuid NOT NULL, invite_token uuid NOT NULL);
GRANT SELECT ON invitation_accounts TO authenticated;
GRANT SELECT, INSERT ON expiry_fixture TO authenticated;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  owner_id uuid := (SELECT account_id FROM invitation_accounts WHERE label = 'owner');
  manager_id uuid := (SELECT account_id FROM invitation_accounts WHERE label = 'manager');
  recipient_id uuid := (SELECT account_id FROM invitation_accounts WHERE label = 'recipient');
  other_id uuid := (SELECT account_id FROM invitation_accounts WHERE label = 'other');
  unconfirmed_id uuid := (SELECT account_id FROM invitation_accounts WHERE label = 'unconfirmed');
  new_id uuid := (SELECT account_id FROM invitation_accounts WHERE label = 'new');
  first_unit uuid;
  second_unit uuid;
  organization_id uuid;
  invitation record;
  cancelled record;
  admin_invitation record;
  unconfirmed_invitation record;
  former_manager_invitation record;
  new_invitation record;
BEGIN
  IF has_function_privilege('anon', 'public.accept_workspace_unit_email_invitation(uuid)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.create_workspace_unit_email_invitation(uuid,text,text,text)', 'EXECUTE')
    OR has_table_privilege('authenticated', 'public.workspace_unit_email_invitations', 'SELECT') THEN
    RAISE EXCEPTION 'Invitation data or commands are exposed';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  first_unit := public.create_workspace_organization('Empresa Convite', 'Unidade A');
  SELECT unit.organization_id INTO organization_id FROM public.workspace_units AS unit WHERE unit.id = first_unit;
  second_unit := public.create_workspace_unit(organization_id, 'Unidade B');
  PERFORM public.invite_workspace_unit_member(first_unit, manager_id, 'admin');
  SELECT * INTO admin_invitation FROM public.create_workspace_unit_email_invitation(first_unit, 'other-invite@example.test', '  Operador de teste  ', 'admin');
  SELECT * INTO new_invitation FROM public.create_workspace_unit_email_invitation(second_unit, 'new-invite@example.test', '  Operador de teste  ');

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  BEGIN
    PERFORM public.create_workspace_unit_email_invitation(first_unit, 'recipient-invite@example.test', '  Operador de teste  ', 'technician');
    RAISE EXCEPTION 'Pending administrator could invite';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public.accept_workspace_unit_invitation(first_unit);

  BEGIN
    PERFORM public.create_workspace_unit_email_invitation(first_unit, 'recipient-invite@example.test', '   ');
    RAISE EXCEPTION 'A new invitation accepted a blank job title';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;


  BEGIN
    PERFORM public.create_workspace_unit_email_invitation(first_unit, 'recipient-invite@example.test', '  Operador de teste  ', 'admin');
    RAISE EXCEPTION 'Unit administrator could appoint another administrator';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.cancel_workspace_unit_email_invitation(first_unit, admin_invitation.invitation_id);
    RAISE EXCEPTION 'Unit administrator could cancel an administrator invitation';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.create_workspace_unit_email_invitation(second_unit, 'recipient-invite@example.test', '  Operador de teste  ', 'technician');
    RAISE EXCEPTION 'Unit administrator could invite outside their unit';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  SELECT * INTO invitation
  FROM public.create_workspace_unit_email_invitation(first_unit, ' Recipient-Invite@Example.TEST ', '  Operador de teste  ', 'technician');
  IF invitation.expires_at NOT BETWEEN clock_timestamp() + interval '23 hours 59 minutes'
    AND clock_timestamp() + interval '24 hours' THEN
    RAISE EXCEPTION 'A new invitation does not expire within 24 hours';
  END IF;
  BEGIN
    PERFORM public.create_workspace_unit_email_invitation(first_unit, 'recipient-invite@example.test', '  Operador de teste  ', 'viewer');
    RAISE EXCEPTION 'Duplicate pending invitation was created';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  SELECT * INTO cancelled
  FROM public.create_workspace_unit_email_invitation(first_unit, 'cancel-invite@example.test', '  Operador de teste  ', 'viewer');
  PERFORM public.cancel_workspace_unit_email_invitation(first_unit, cancelled.invitation_id);
  SELECT * INTO unconfirmed_invitation
  FROM public.create_workspace_unit_email_invitation(first_unit, 'unconfirmed-invite@example.test', '  Operador de teste  ', 'viewer');

  PERFORM set_config('request.jwt.claim.sub', other_id::text, true);
  BEGIN
    PERFORM public.accept_workspace_unit_email_invitation(invitation.invite_token);
    RAISE EXCEPTION 'A different account could use the link';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', unconfirmed_id::text, true);
  BEGIN
    PERFORM public.accept_workspace_unit_email_invitation(unconfirmed_invitation.invite_token);
    RAISE EXCEPTION 'An unconfirmed account could accept';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', recipient_id::text, true);
  IF EXISTS (SELECT 1 FROM public.workspace_units) THEN
    RAISE EXCEPTION 'A pending email invitation exposed workspace data';
  END IF;
  BEGIN
    PERFORM public.create_workspace_unit_email_invitation(first_unit, 'member-invite@example.test', '  Operador de teste  ', 'viewer');
    RAISE EXCEPTION 'An ordinary user could invite';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  UPDATE public.profiles SET job_title = 'Cargo já preenchido' WHERE id = recipient_id;
  IF public.accept_workspace_unit_email_invitation(invitation.invite_token) IS DISTINCT FROM first_unit THEN
    RAISE EXCEPTION 'Acceptance did not return the expected unit';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.workspace_unit_members
    WHERE unit_id = first_unit AND account_id = recipient_id AND role = 'technician' AND accepted_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Invitation did not grant the expected membership';
  END IF;
  IF (SELECT job_title FROM public.profiles WHERE id = recipient_id) IS DISTINCT FROM 'Cargo já preenchido' THEN
    RAISE EXCEPTION 'Invitation overwrote the existing profile job title';
  END IF;
  BEGIN
    PERFORM public.accept_workspace_unit_email_invitation(invitation.invite_token);
    RAISE EXCEPTION 'Invitation token could be reused';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.list_workspace_unit_access(first_unit);
    RAISE EXCEPTION 'Technician could view the access directory';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.change_workspace_unit_member_role(first_unit, recipient_id, 'auditor');
    RAISE EXCEPTION 'Technician could change their own role';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  BEGIN
    PERFORM public.list_workspace_unit_access(second_unit);
    RAISE EXCEPTION 'Unit administrator could list another unit';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF NOT EXISTS (
    SELECT FROM public.list_workspace_unit_access(first_unit)
    WHERE entry_id = recipient_id AND email = 'recipient-invite@example.test' AND status = 'active'
  ) OR NOT EXISTS (
    SELECT FROM public.list_workspace_unit_access(first_unit)
    WHERE entry_id = cancelled.invitation_id AND status = 'cancelled'
  ) THEN
    RAISE EXCEPTION 'Access directory did not show the expected member and invitation';
  END IF;
  BEGIN
    PERFORM public.change_workspace_unit_member_role(first_unit, recipient_id, 'admin');
    RAISE EXCEPTION 'Unit administrator could promote a member to administrator';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.revoke_workspace_unit_member(first_unit, manager_id);
    RAISE EXCEPTION 'Unit administrator could remove an administrator';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.revoke_workspace_unit_member(second_unit, new_id);
    RAISE EXCEPTION 'Unit administrator could revoke access in another unit';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM public.change_workspace_unit_member_role(first_unit, recipient_id, 'reviewer');
  IF NOT EXISTS (
    SELECT FROM public.list_workspace_unit_access(first_unit)
    WHERE entry_id = recipient_id AND role = 'reviewer'
  ) THEN
    RAISE EXCEPTION 'An authorized role change did not take effect';
  END IF;


  PERFORM set_config('request.jwt.claim.sub', new_id::text, true);
  IF public.accept_workspace_unit_email_invitation(new_invitation.invite_token) <> second_unit THEN
    RAISE EXCEPTION 'A confirmed new account could not activate its access';
  END IF;
  IF EXISTS (SELECT 1 FROM public.workspace_unit_members WHERE account_id = new_id) THEN
    RAISE EXCEPTION 'The new account saw workspace memberships before completing its profile';
  END IF;
  UPDATE public.profiles SET display_name = 'Pessoa convidada' WHERE id = new_id;
  IF NOT EXISTS (
    SELECT 1 FROM public.workspace_unit_members WHERE unit_id = second_unit AND account_id = new_id AND role = 'viewer'
  ) THEN
    RAISE EXCEPTION 'An invitation without a role did not grant read-only access';
  END IF;
  IF (SELECT job_title FROM public.profiles WHERE id = new_id) IS DISTINCT FROM 'Operador de teste' THEN
    RAISE EXCEPTION 'Invitation job title was not assigned to the recipient profile';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  PERFORM public.invite_workspace_unit_member(second_unit, recipient_id, 'viewer');
  PERFORM set_config('request.jwt.claim.sub', recipient_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(second_unit);
  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  BEGIN
    PERFORM public.revoke_workspace_unit_member(second_unit, recipient_id);
    RAISE EXCEPTION 'Unit administrator could revoke an active membership in another unit';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public.revoke_workspace_unit_member(first_unit, recipient_id);
  PERFORM set_config('request.jwt.claim.sub', recipient_id::text, true);
  IF EXISTS (SELECT 1 FROM public.workspace_unit_members WHERE unit_id = first_unit AND account_id = recipient_id)
    OR NOT EXISTS (SELECT 1 FROM public.workspace_unit_members WHERE unit_id = second_unit AND account_id = recipient_id) THEN
    RAISE EXCEPTION 'Revocation did not preserve the membership in the other unit';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  SELECT * INTO former_manager_invitation
  FROM public.create_workspace_unit_email_invitation(first_unit, 'new-invite@example.test', '  Operador de teste  ', 'viewer');
  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  PERFORM public.cancel_workspace_unit_email_invitation(first_unit, admin_invitation.invitation_id);
  PERFORM public.revoke_workspace_unit_member(first_unit, manager_id);
  IF EXISTS (
    SELECT 1 FROM public.workspace_audit_events
    WHERE workspace_unit_id = first_unit AND details::text LIKE '%@example.test%'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.workspace_audit_events WHERE workspace_unit_id = first_unit
      AND entity_id = cancelled.invitation_id AND details->>'action' = 'email_invitation_cancelled'
  ) THEN
    RAISE EXCEPTION 'Invitation audit is missing or discloses the recipient address';
  END IF;
  INSERT INTO expiry_fixture
  SELECT created.invitation_id, created.invite_token
  FROM public.create_workspace_unit_email_invitation(second_unit, 'other-invite@example.test', '  Operador de teste  ', 'viewer') AS created;

  PERFORM set_config('request.jwt.claim.sub', other_id::text, true);
  BEGIN
    PERFORM public.accept_workspace_unit_email_invitation(admin_invitation.invite_token);
    RAISE EXCEPTION 'Cancelled invitation could be accepted by the intended recipient';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', new_id::text, true);
  BEGIN
    PERFORM public.accept_workspace_unit_email_invitation(former_manager_invitation.invite_token);
    RAISE EXCEPTION 'An invitation survived revocation of its issuer';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

RESET ROLE;
-- Simulate an invitation issued before job titles were introduced.
UPDATE public.workspace_unit_email_invitations
SET expires_at = clock_timestamp() - interval '1 second', job_title = NULL
WHERE id = (SELECT invitation_id FROM expiry_fixture);
UPDATE public.profiles SET job_title = '' WHERE id = (SELECT account_id FROM invitation_accounts WHERE label = 'other');
SET LOCAL ROLE authenticated;

DO $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', (SELECT account_id::text FROM invitation_accounts WHERE label = 'other'), true);
  BEGIN
    PERFORM public.accept_workspace_unit_email_invitation((SELECT invite_token FROM expiry_fixture));
    RAISE EXCEPTION 'Expired invitation could be accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

RESET ROLE;
CREATE TEMP TABLE renewal_fixture (old_token uuid, new_token uuid, target_unit uuid);
GRANT ALL ON renewal_fixture TO authenticated, service_role;
GRANT SELECT ON expiry_fixture TO service_role;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  manager_id uuid := (SELECT account_id FROM invitation_accounts WHERE label = 'manager');
  owner_id uuid := (SELECT account_id FROM invitation_accounts WHERE label = 'owner');
  invitation_key uuid := (SELECT invitation_id FROM expiry_fixture);
  unit_key uuid;
BEGIN
  IF has_function_privilege('authenticated', 'public.get_workspace_unit_email_invitation(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'An authenticated client could inspect a delivery link directly';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  SELECT id INTO unit_key FROM public.workspace_units WHERE name = 'Unidade B';

  PERFORM set_config('request.jwt.claim.sub', manager_id::text, true);
  BEGIN
    PERFORM public.renew_workspace_unit_email_invitation(unit_key, invitation_key);
    RAISE EXCEPTION 'Revoked administrator could resend an invitation';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  INSERT INTO renewal_fixture (old_token, new_token, target_unit)
  SELECT invite_token, public.renew_workspace_unit_email_invitation(unit_key, invitation_key), unit_key FROM expiry_fixture;
  BEGIN
    PERFORM public.renew_workspace_unit_email_invitation(unit_key, invitation_key);
    RAISE EXCEPTION 'Invitation was resent immediately';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
END;
$$;

SET LOCAL ROLE service_role;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM renewal_fixture fixture, LATERAL public.get_workspace_unit_email_invitation(fixture.old_token)
  ) OR NOT EXISTS (
    SELECT 1 FROM renewal_fixture fixture, LATERAL public.get_workspace_unit_email_invitation(fixture.new_token) invitation
    WHERE invitation.email = 'other-invite@example.test' AND invitation.role = 'viewer'
      AND invitation.expires_at BETWEEN clock_timestamp() + interval '23 hours 59 minutes'
        AND clock_timestamp() + interval '24 hours'
  ) THEN
    RAISE EXCEPTION 'Renewal did not replace the delivery link';
  END IF;
END;
$$;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  old_link uuid := (SELECT old_token FROM renewal_fixture);
  new_link uuid := (SELECT new_token FROM renewal_fixture);
BEGIN
  PERFORM set_config('request.jwt.claim.sub', (SELECT account_id::text FROM invitation_accounts WHERE label = 'other'), true);
  BEGIN
    PERFORM public.accept_workspace_unit_email_invitation(old_link);
    RAISE EXCEPTION 'A replaced link could still be accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF public.accept_workspace_unit_email_invitation(new_link) IS DISTINCT FROM (SELECT target_unit FROM renewal_fixture) THEN
    RAISE EXCEPTION 'The replacement link could not be accepted';
  END IF;
  IF (SELECT job_title FROM public.profiles WHERE id = auth.uid()) IS DISTINCT FROM '' THEN
    RAISE EXCEPTION 'Accepting a legacy invitation should leave the missing job title for profile completion';
  END IF;
END;
$$;


ROLLBACK;
