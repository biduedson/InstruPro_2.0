BEGIN;

CREATE TABLE public.workspace_organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  created_by uuid NOT NULL REFERENCES public.profiles(id)
);

CREATE TABLE public.workspace_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.workspace_organizations(id),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  UNIQUE (organization_id, name)
);

CREATE TABLE public.workspace_unit_members (
  unit_id uuid NOT NULL REFERENCES public.workspace_units(id),
  account_id uuid NOT NULL REFERENCES public.profiles(id),
  role text NOT NULL CHECK (role IN ('admin', 'technician', 'reviewer', 'approver', 'auditor', 'viewer')),
  invited_by uuid NOT NULL REFERENCES public.profiles(id),
  accepted_at timestamptz,
  PRIMARY KEY (unit_id, account_id),
  CHECK (account_id <> invited_by)
);

CREATE INDEX workspace_unit_members_account_idx ON public.workspace_unit_members (account_id, unit_id);

CREATE SCHEMA workspace_private;
REVOKE ALL ON SCHEMA workspace_private FROM PUBLIC;
GRANT USAGE ON SCHEMA workspace_private TO authenticated;

CREATE FUNCTION workspace_private.manages_unit(target_unit uuid, organization_only boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT FROM public.workspace_units u
    JOIN public.workspace_organizations o ON o.id = u.organization_id
    WHERE u.id = target_unit AND (
      o.created_by = auth.uid() OR (NOT organization_only AND EXISTS (
        SELECT FROM public.workspace_unit_members m
        WHERE m.unit_id = u.id AND m.account_id = auth.uid()
          AND m.accepted_at IS NOT NULL AND m.role = 'admin'
      ))
    )
  );
$$;

CREATE FUNCTION workspace_private.can_list_unit(target_unit uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT workspace_private.manages_unit(target_unit, true) OR EXISTS (
    SELECT FROM public.workspace_unit_members
    WHERE unit_id = target_unit AND account_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION workspace_private.manages_unit(uuid, boolean),
  workspace_private.can_list_unit(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION workspace_private.manages_unit(uuid, boolean),
  workspace_private.can_list_unit(uuid) TO authenticated;

ALTER TABLE public.workspace_organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_unit_members ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.workspace_organizations, public.workspace_units, public.workspace_unit_members
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.workspace_organizations, public.workspace_units, public.workspace_unit_members TO authenticated;

CREATE POLICY workspace_organizations_read ON public.workspace_organizations FOR SELECT TO authenticated
  USING (created_by = (SELECT auth.uid()) OR EXISTS (
    SELECT FROM public.workspace_units u WHERE u.organization_id = workspace_organizations.id
      AND workspace_private.can_list_unit(u.id)
  ));

CREATE POLICY workspace_units_read ON public.workspace_units FOR SELECT TO authenticated
  USING (workspace_private.can_list_unit(id));

CREATE POLICY workspace_unit_members_read ON public.workspace_unit_members FOR SELECT TO authenticated
  USING (account_id = (SELECT auth.uid()) OR workspace_private.manages_unit(unit_id, false));

CREATE FUNCTION public.create_workspace_organization(organization_name text, first_unit_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  organization_key uuid;
  unit_key uuid;
BEGIN
  IF NOT EXISTS (SELECT FROM public.profiles WHERE id = auth.uid() AND role = 'admin' FOR SHARE) THEN
    RAISE EXCEPTION 'workspace_organization_forbidden' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.workspace_organizations (name, created_by)
    VALUES (btrim(organization_name), auth.uid()) RETURNING id INTO organization_key;
  INSERT INTO public.workspace_units (organization_id, name)
    VALUES (organization_key, btrim(first_unit_name)) RETURNING id INTO unit_key;
  RETURN unit_key;
END;
$$;

CREATE FUNCTION public.create_workspace_unit(target_organization uuid, unit_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  unit_key uuid;
BEGIN
  IF NOT EXISTS (SELECT FROM public.workspace_organizations WHERE id = target_organization AND created_by = auth.uid()) THEN
    RAISE EXCEPTION 'workspace_unit_forbidden' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.workspace_units (organization_id, name)
    VALUES (target_organization, btrim(unit_name)) RETURNING id INTO unit_key;
  RETURN unit_key;
END;
$$;

CREATE FUNCTION public.invite_workspace_unit_member(target_unit uuid, target_account uuid, member_role text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'workspace_invitation_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.workspace_units WHERE id = target_unit FOR UPDATE;
  IF NOT workspace_private.manages_unit(target_unit, member_role = 'admin') OR target_account = auth.uid() OR EXISTS (
    SELECT FROM public.workspace_units u
    JOIN public.workspace_organizations o ON o.id = u.organization_id
    WHERE u.id = target_unit AND o.created_by = target_account
  ) THEN
    RAISE EXCEPTION 'workspace_invitation_forbidden' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.workspace_unit_members (unit_id, account_id, role, invited_by)
    VALUES (target_unit, target_account, member_role, auth.uid());
END;
$$;

CREATE FUNCTION public.accept_workspace_unit_invitation(target_unit uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.workspace_unit_members SET accepted_at = COALESCE(accepted_at, statement_timestamp())
    WHERE unit_id = target_unit AND account_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'workspace_invitation_unavailable' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE FUNCTION public.revoke_workspace_unit_member(target_unit uuid, target_account uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'workspace_revocation_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.workspace_units WHERE id = target_unit FOR UPDATE;
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'workspace_revocation_forbidden' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.workspace_unit_members
    WHERE unit_id = target_unit AND account_id = target_account
      AND (role <> 'admin' OR workspace_private.manages_unit(target_unit, true));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'workspace_membership_unavailable' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.create_workspace_organization(text, text), public.create_workspace_unit(uuid, text),
  public.invite_workspace_unit_member(uuid, uuid, text), public.accept_workspace_unit_invitation(uuid),
  public.revoke_workspace_unit_member(uuid, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_workspace_organization(text, text), public.create_workspace_unit(uuid, text),
  public.invite_workspace_unit_member(uuid, uuid, text), public.accept_workspace_unit_invitation(uuid),
  public.revoke_workspace_unit_member(uuid, uuid) TO authenticated;

COMMIT;
