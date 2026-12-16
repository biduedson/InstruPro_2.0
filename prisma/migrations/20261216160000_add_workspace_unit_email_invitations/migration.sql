BEGIN;

CREATE TABLE public.workspace_unit_email_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES public.workspace_units(id),
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'technician', 'reviewer', 'approver', 'auditor', 'viewer')),
  invited_by uuid NOT NULL REFERENCES public.profiles(id),
  token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  expires_at timestamptz NOT NULL DEFAULT (clock_timestamp() + interval '24 hours'),
  accepted_at timestamptz,
  cancelled_at timestamptz,
  CHECK (accepted_at IS NULL OR cancelled_at IS NULL)
);

CREATE INDEX workspace_unit_email_invitations_pending
  ON public.workspace_unit_email_invitations (unit_id, email, expires_at)
  WHERE accepted_at IS NULL AND cancelled_at IS NULL;

ALTER TABLE public.workspace_unit_email_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workspace_unit_email_invitations FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.create_workspace_unit_email_invitation(
  target_unit uuid, recipient_email text, member_role text DEFAULT 'viewer'
)
RETURNS TABLE (invitation_id uuid, invite_token uuid, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  normalized_email text := lower(btrim(recipient_email));
  new_token uuid := gen_random_uuid();
  new_invitation public.workspace_unit_email_invitations;
BEGIN
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'workspace_email_invitation_forbidden' USING ERRCODE = '42501';
  END IF;

  IF normalized_email IS NULL OR char_length(normalized_email) > 254
    OR normalized_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    OR member_role IS NULL OR member_role NOT IN ('admin', 'technician', 'reviewer', 'approver', 'auditor', 'viewer') THEN
    RAISE EXCEPTION 'workspace_email_invitation_invalid' USING ERRCODE = '22023';
  END IF;

  -- Serialize membership and invitation changes for this unit.
  PERFORM FROM public.workspace_units WHERE id = target_unit FOR UPDATE;
  IF NOT workspace_private.manages_unit(target_unit, member_role = 'admin') THEN
    RAISE EXCEPTION 'workspace_email_invitation_forbidden' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM auth.users AS recipient
    JOIN public.workspace_units AS unit ON unit.id = target_unit
    JOIN public.workspace_organizations AS organization ON organization.id = unit.organization_id
    WHERE lower(recipient.email) = normalized_email
      AND (recipient.id IN (actor, organization.created_by) OR EXISTS (
        SELECT 1 FROM public.workspace_unit_members AS member
        WHERE member.unit_id = target_unit AND member.account_id = recipient.id
      ))
  ) OR EXISTS (
    SELECT 1 FROM public.workspace_unit_email_invitations AS invitation
    WHERE invitation.unit_id = target_unit AND invitation.email = normalized_email
      AND invitation.accepted_at IS NULL AND invitation.cancelled_at IS NULL
      AND invitation.expires_at > clock_timestamp()
  ) THEN
    RAISE EXCEPTION 'workspace_email_invitation_already_exists' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.workspace_unit_email_invitations (unit_id, email, role, invited_by, token_hash)
  VALUES (target_unit, normalized_email, member_role, actor, sha256(convert_to(new_token::text, 'UTF8')))
  RETURNING * INTO new_invitation;

  PERFORM workspace_private.append_workspace_audit(
    target_unit, 'unit_access_changed', new_invitation.id, NULL,
    jsonb_build_object('role', member_role), jsonb_build_object('action', 'email_invitation_created')
  );
  RETURN QUERY SELECT new_invitation.id, new_token, new_invitation.expires_at;
END;
$$;

CREATE FUNCTION public.accept_workspace_unit_email_invitation(invite_token uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  actor_email text;
  invitation public.workspace_unit_email_invitations;
  organization_owner uuid;
  accepted_time timestamptz;
BEGIN
  SELECT lower(recipient.email) INTO actor_email
  FROM auth.users AS recipient
  WHERE recipient.id = actor AND recipient.email_confirmed_at IS NOT NULL;

  IF actor_email IS NULL OR invite_token IS NULL THEN
    RAISE EXCEPTION 'workspace_email_invitation_unavailable' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO invitation FROM public.workspace_unit_email_invitations
  WHERE token_hash = sha256(convert_to(invite_token::text, 'UTF8'));
  IF NOT FOUND OR invitation.email <> actor_email THEN
    RAISE EXCEPTION 'workspace_email_invitation_unavailable' USING ERRCODE = '42501';
  END IF;

  SELECT organization.created_by INTO organization_owner
  FROM public.workspace_units AS unit
  JOIN public.workspace_organizations AS organization ON organization.id = unit.organization_id
  WHERE unit.id = invitation.unit_id FOR UPDATE OF unit;

  -- Re-read under the unit lock to catch concurrent cancellation or acceptance.
  SELECT * INTO invitation FROM public.workspace_unit_email_invitations
  WHERE id = invitation.id AND token_hash = sha256(convert_to(invite_token::text, 'UTF8'));
  accepted_time := clock_timestamp();
  IF NOT FOUND OR invitation.accepted_at IS NOT NULL OR invitation.cancelled_at IS NOT NULL
    OR invitation.expires_at <= accepted_time OR actor IN (invitation.invited_by, organization_owner)
    OR (invitation.invited_by <> organization_owner AND (
      invitation.role = 'admin' OR NOT EXISTS (
        SELECT 1 FROM public.workspace_unit_members AS inviter
        WHERE inviter.unit_id = invitation.unit_id AND inviter.account_id = invitation.invited_by
          AND inviter.role = 'admin' AND inviter.accepted_at IS NOT NULL
      )
    )) THEN
    RAISE EXCEPTION 'workspace_email_invitation_unavailable' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.profiles (id) VALUES (actor) ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.workspace_unit_members (unit_id, account_id, role, invited_by, accepted_at)
  VALUES (invitation.unit_id, actor, invitation.role, invitation.invited_by, accepted_time)
  ON CONFLICT (unit_id, account_id) DO NOTHING;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'workspace_email_invitation_unavailable' USING ERRCODE = '42501';
  END IF;

  UPDATE public.workspace_unit_email_invitations SET accepted_at = accepted_time WHERE id = invitation.id;
  RETURN invitation.unit_id;
END;
$$;

CREATE FUNCTION public.cancel_workspace_unit_email_invitation(target_unit uuid, target_invitation uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  cancelled_role text;
BEGIN
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'workspace_email_invitation_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.workspace_units WHERE id = target_unit FOR UPDATE;
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'workspace_email_invitation_forbidden' USING ERRCODE = '42501';
  END IF;

  UPDATE public.workspace_unit_email_invitations
  SET cancelled_at = clock_timestamp()
  WHERE id = target_invitation AND unit_id = target_unit
    AND accepted_at IS NULL AND cancelled_at IS NULL
    AND (role <> 'admin' OR workspace_private.manages_unit(target_unit, true))
  RETURNING role INTO cancelled_role;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'workspace_email_invitation_unavailable' USING ERRCODE = '42501';
  END IF;
  PERFORM workspace_private.append_workspace_audit(
    target_unit, 'unit_access_changed', target_invitation, NULL,
    jsonb_build_object('role', cancelled_role), jsonb_build_object('action', 'email_invitation_cancelled')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_workspace_unit_email_invitation(uuid, text, text),
  public.accept_workspace_unit_email_invitation(uuid),
  public.cancel_workspace_unit_email_invitation(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_workspace_unit_email_invitation(uuid, text, text),
  public.accept_workspace_unit_email_invitation(uuid),
  public.cancel_workspace_unit_email_invitation(uuid, uuid) TO authenticated;

COMMIT;
