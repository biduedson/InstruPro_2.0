BEGIN;

CREATE FUNCTION public.get_workspace_unit_email_invitation(invite_token uuid)
RETURNS TABLE (email text, role text, unit_name text, organization_name text, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT invitation.email, invitation.role, unit.name, organization.name, invitation.expires_at
  FROM public.workspace_unit_email_invitations AS invitation
  JOIN public.workspace_units AS unit ON unit.id = invitation.unit_id
  JOIN public.workspace_organizations AS organization ON organization.id = unit.organization_id
  WHERE invitation.token_hash = sha256(convert_to(invite_token::text, 'UTF8'))
    AND invitation.accepted_at IS NULL AND invitation.cancelled_at IS NULL
    AND invitation.expires_at > statement_timestamp()
    AND (
      invitation.invited_by = organization.created_by OR (
        invitation.role <> 'admin' AND EXISTS (
          SELECT 1 FROM public.workspace_unit_members AS manager
          WHERE manager.account_id = invitation.invited_by AND manager.unit_id = invitation.unit_id
            AND manager.role = 'admin' AND manager.accepted_at IS NOT NULL
        )
      )
    );
$$;

CREATE FUNCTION public.renew_workspace_unit_email_invitation(target_unit uuid, target_invitation uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  invitation public.workspace_unit_email_invitations;
  now_at timestamptz;
  fresh_token uuid := gen_random_uuid();
BEGIN
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'workspace_email_invitation_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.workspace_units WHERE id = target_unit FOR UPDATE;
  SELECT * INTO invitation FROM public.workspace_unit_email_invitations
  WHERE id = target_invitation AND unit_id = target_unit;
  IF NOT FOUND OR invitation.accepted_at IS NOT NULL OR invitation.cancelled_at IS NOT NULL
    OR NOT workspace_private.manages_unit(target_unit, invitation.role = 'admin') THEN
    RAISE EXCEPTION 'workspace_email_invitation_unavailable' USING ERRCODE = '42501';
  END IF;

  now_at := clock_timestamp();
  IF invitation.expires_at > now_at + interval '24 hours' - interval '1 minute' THEN
    RAISE EXCEPTION 'workspace_email_invitation_cooldown' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.workspace_unit_email_invitations AS item
    WHERE item.unit_id = target_unit AND item.email = invitation.email AND item.id <> invitation.id
      AND item.accepted_at IS NULL AND item.cancelled_at IS NULL AND item.expires_at > now_at
  ) THEN
    RAISE EXCEPTION 'workspace_email_invitation_already_exists' USING ERRCODE = '23505';
  END IF;

  UPDATE public.workspace_unit_email_invitations
  SET token_hash = sha256(convert_to(fresh_token::text, 'UTF8')),
    invited_by = auth.uid(), expires_at = now_at + interval '24 hours'
  WHERE id = target_invitation;

  PERFORM workspace_private.append_workspace_audit(target_unit, 'unit_access_changed', target_invitation, NULL,
    jsonb_build_object('role', invitation.role), jsonb_build_object('action', 'email_invitation_renewed'));
  RETURN fresh_token;
END;
$$;

REVOKE ALL ON FUNCTION public.get_workspace_unit_email_invitation(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_workspace_unit_email_invitation(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.renew_workspace_unit_email_invitation(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.renew_workspace_unit_email_invitation(uuid, uuid) TO authenticated;

COMMIT;
