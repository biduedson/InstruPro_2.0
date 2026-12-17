BEGIN;

ALTER TABLE public.workspace_unit_email_invitations
  ADD COLUMN job_title text CHECK (job_title IS NULL OR (
    char_length(job_title) BETWEEN 1 AND 100 AND job_title ~ '[^[:space:]]'
  ));

-- Reuse the established lock, unit authorization and invitation audit.
ALTER FUNCTION public.create_workspace_unit_email_invitation(uuid, text, text) SET SCHEMA workspace_private;
REVOKE ALL ON FUNCTION workspace_private.create_workspace_unit_email_invitation(uuid, text, text)
  FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.create_workspace_unit_email_invitation(
  target_unit uuid, recipient_email text, recipient_job_title text, member_role text DEFAULT 'viewer'
)
RETURNS TABLE (invitation_id uuid, invite_token uuid, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  normalized_job_title text := regexp_replace(recipient_job_title, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  created record;
BEGIN
  IF normalized_job_title IS NULL OR char_length(normalized_job_title) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'workspace_email_invitation_job_title_invalid' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO STRICT created
  FROM workspace_private.create_workspace_unit_email_invitation(target_unit, recipient_email, member_role);
  UPDATE public.workspace_unit_email_invitations SET job_title = normalized_job_title
    WHERE id = created.invitation_id;
  RETURN QUERY SELECT created.invitation_id, created.invite_token, created.expires_at;
END;
$$;

REVOKE ALL ON FUNCTION public.create_workspace_unit_email_invitation(uuid, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_workspace_unit_email_invitation(uuid, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_workspace_unit_email_invitation(invite_token uuid)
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

  INSERT INTO public.profiles (id, job_title) VALUES (actor, COALESCE(invitation.job_title, ''))
  ON CONFLICT (id) DO UPDATE SET job_title = EXCLUDED.job_title
    WHERE invitation.job_title IS NOT NULL AND btrim(public.profiles.job_title) = '';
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

COMMIT;
