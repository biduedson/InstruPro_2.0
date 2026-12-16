BEGIN;

CREATE FUNCTION public.list_workspace_unit_access(target_unit uuid)
RETURNS TABLE (entry_id uuid, entry_kind text, name text, email text, role text, status text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'workspace_unit_access_forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT member.account_id, 'member'::text, profile.display_name, account.email::text, member.role,
      CASE WHEN member.accepted_at IS NULL THEN 'pending' ELSE 'active' END
    FROM public.workspace_unit_members AS member
    JOIN public.profiles AS profile ON profile.id = member.account_id
    LEFT JOIN auth.users AS account ON account.id = member.account_id
    WHERE member.unit_id = target_unit
    UNION ALL
    SELECT invitation.id, 'invitation'::text, ''::text, invitation.email, invitation.role,
      CASE WHEN invitation.cancelled_at IS NOT NULL THEN 'cancelled'
        WHEN invitation.expires_at <= statement_timestamp() THEN 'expired' ELSE 'pending' END
    FROM public.workspace_unit_email_invitations AS invitation
    WHERE invitation.unit_id = target_unit AND invitation.accepted_at IS NULL;
END;
$$;

CREATE FUNCTION public.change_workspace_unit_member_role(target_unit uuid, target_account uuid, member_role text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  current_role text;
BEGIN
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'workspace_unit_access_forbidden' USING ERRCODE = '42501';
  END IF;
  IF member_role IS NULL OR member_role NOT IN ('admin', 'technician', 'reviewer', 'approver', 'auditor', 'viewer') THEN
    RAISE EXCEPTION 'workspace_unit_role_invalid' USING ERRCODE = '22023';
  END IF;

  PERFORM FROM public.workspace_units WHERE id = target_unit FOR UPDATE;
  SELECT member.role INTO current_role FROM public.workspace_unit_members AS member
    WHERE member.unit_id = target_unit AND member.account_id = target_account AND member.accepted_at IS NOT NULL;
  IF NOT FOUND OR NOT workspace_private.manages_unit(target_unit, current_role = 'admin' OR member_role = 'admin') THEN
    RAISE EXCEPTION 'workspace_unit_access_forbidden' USING ERRCODE = '42501';
  END IF;

  UPDATE public.workspace_unit_members SET role = member_role
  WHERE unit_id = target_unit AND account_id = target_account AND role IS DISTINCT FROM member_role;
END;
$$;

REVOKE ALL ON FUNCTION public.list_workspace_unit_access(uuid),
  public.change_workspace_unit_member_role(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_workspace_unit_access(uuid),
  public.change_workspace_unit_member_role(uuid, uuid, text) TO authenticated;

COMMIT;
