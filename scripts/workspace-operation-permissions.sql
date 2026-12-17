BEGIN;

CREATE TEMP TABLE authorized_fixture (label text PRIMARY KEY, id uuid DEFAULT gen_random_uuid());
INSERT INTO authorized_fixture (label) VALUES ('owner'), ('technician'), ('reader'), ('partial'), ('unit'), ('record');
INSERT INTO public.profiles (id, role, display_name, job_title)
SELECT id, CASE WHEN label = 'owner' THEN 'admin' ELSE 'user' END, label,
  CASE WHEN label = 'partial' THEN ' ' ELSE 'Cargo de teste' END
FROM authorized_fixture WHERE label NOT IN ('unit', 'record');
GRANT SELECT, UPDATE ON authorized_fixture TO authenticated;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  owner_id uuid := (SELECT id FROM authorized_fixture WHERE label = 'owner');
  tech_id uuid := (SELECT id FROM authorized_fixture WHERE label = 'technician');
  reader_id uuid := (SELECT id FROM authorized_fixture WHERE label = 'reader');
  partial_id uuid := (SELECT id FROM authorized_fixture WHERE label = 'partial');
  unit_id uuid;
  instrument_id uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  unit_id := public.create_workspace_organization('Authorization fixture', 'Unit');
  PERFORM public.invite_workspace_unit_member(unit_id, tech_id, 'technician');
  PERFORM public.invite_workspace_unit_member(unit_id, reader_id, 'viewer');
  PERFORM public.invite_workspace_unit_member(unit_id, partial_id, 'technician');

  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_id, 'AUTH-01', 'Fixture', 'Bench', 'Pressão', 0, 100, 'bar', 1) RETURNING id INTO instrument_id;

  PERFORM set_config('request.jwt.claim.sub', partial_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_id);
  IF EXISTS (SELECT FROM public.instruments WHERE id = instrument_id)
    OR EXISTS (SELECT FROM public.workspace_units WHERE id = unit_id)
    OR public.can_operate_instrument_scope(unit_id) THEN
    RAISE EXCEPTION 'Incomplete profile could read or operate on unit data';
  END IF;
  UPDATE public.profiles SET job_title = 'Cargo preenchido' WHERE id = partial_id;
  IF NOT public.can_operate_instrument_scope(unit_id) THEN
    RAISE EXCEPTION 'Completing the profile did not release the assigned role';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', reader_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_id);
  IF NOT EXISTS (SELECT FROM public.instruments WHERE id = instrument_id)
    OR public.can_operate_instrument_scope(unit_id) THEN
    RAISE EXCEPTION 'Read-only inventory permissions do not match the unit role';
  END IF;
  BEGIN
    PERFORM public.record_audited_report_export(unit_id, 'inventario-instrumentos', 'pdf');
    RAISE EXCEPTION 'Reader could export directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', tech_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_id);
  PERFORM public.record_audited_report_export(unit_id, 'inventario-instrumentos', 'pdf');
  BEGIN
    PERFORM public.record_audited_report_export(unit_id, 'ordens-servico', 'pdf');
    RAISE EXCEPTION 'Technician could export a management report';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.change_workspace_unit_member_role(unit_id, reader_id, 'admin');
    RAISE EXCEPTION 'Technician could change access directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  PERFORM public.revoke_workspace_unit_member(unit_id, tech_id);
  PERFORM set_config('request.jwt.claim.sub', tech_id::text, true);
  IF EXISTS (SELECT FROM public.instruments WHERE id = instrument_id)
    OR public.can_operate_instrument_scope(unit_id) THEN
    RAISE EXCEPTION 'Revocation did not take effect on the next request';
  END IF;
END;
$$;

ROLLBACK;
