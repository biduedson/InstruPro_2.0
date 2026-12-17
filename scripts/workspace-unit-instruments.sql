BEGIN;

CREATE TEMP TABLE inventory_accounts (key text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), role text NOT NULL);
INSERT INTO inventory_accounts (key, role)
VALUES ('admin', 'admin'), ('technician', 'viewer'), ('viewer', 'user'), ('outside', 'user');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, role, 'Perfil de teste', 'Cargo de teste' FROM inventory_accounts;
GRANT SELECT ON inventory_accounts TO authenticated;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  admin_id uuid := (SELECT id FROM inventory_accounts WHERE key = 'admin');
  technician_id uuid := (SELECT id FROM inventory_accounts WHERE key = 'technician');
  viewer_id uuid := (SELECT id FROM inventory_accounts WHERE key = 'viewer');
  outside_id uuid := (SELECT id FROM inventory_accounts WHERE key = 'outside');
  first_unit uuid;
  second_unit uuid;
  shared_id uuid;
  personal_id uuid;
  changed integer;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  first_unit := public.create_workspace_organization('Inventário de teste', 'Unidade A');
  second_unit := public.create_workspace_unit((SELECT organization_id FROM public.workspace_units WHERE id = first_unit), 'Unidade B');
  PERFORM public.invite_workspace_unit_member(first_unit, technician_id, 'technician');
  PERFORM public.invite_workspace_unit_member(first_unit, viewer_id, 'viewer');
  PERFORM public.invite_workspace_unit_member(second_unit, outside_id, 'technician');

  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES ('TAG-1', 'Private', 'Bench', 'Pressão', 0, 100, 'bar', 1) RETURNING id INTO personal_id;
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (first_unit, 'TAG-1', 'First', 'Bench', 'Pressão', 0, 100, 'bar', 1) RETURNING id INTO shared_id;
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (second_unit, 'TAG-1', 'Second', 'Bench', 'Pressão', 0, 100, 'bar', 1);

  BEGIN
    UPDATE public.instruments SET workspace_unit_id = first_unit WHERE id = personal_id;
    RAISE EXCEPTION 'Existing personal instrument was transferred without approval';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'instrument_scope_immutable' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', technician_id::text, true);
  IF EXISTS (SELECT FROM public.instruments) OR EXISTS (SELECT FROM public.instrument_events) THEN
    RAISE EXCEPTION 'A pending member could see instruments or their events';
  END IF;
  PERFORM public.accept_workspace_unit_invitation(first_unit);
  IF (SELECT count(*) FROM public.instruments) <> 1 OR EXISTS (SELECT FROM public.instruments WHERE id = personal_id) THEN
    RAISE EXCEPTION 'Unit technician received instruments from another scope';
  END IF;
  UPDATE public.instruments SET description = 'Updated by technician' WHERE id = shared_id;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN RAISE EXCEPTION 'Scoped technician could not edit a coworker instrument'; END IF;
  PERFORM public.record_instrument_maintenance(shared_id, 'Checked by technician');

  BEGIN
    INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
    VALUES (first_unit, 'TAG-1', 'Duplicate', 'Bench', 'Pressão', 0, 100, 'bar', 1);
    RAISE EXCEPTION 'Two members registered the same TAG in one unit';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', viewer_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(first_unit);
  IF (SELECT count(*) FROM public.instrument_events WHERE instrument_id = shared_id AND actor_id = technician_id) <> 2 THEN
    RAISE EXCEPTION 'Shared history did not preserve the technician as actor';
  END IF;
  UPDATE public.instruments SET description = 'Read-only user changed the record' WHERE id = shared_id;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 0 THEN RAISE EXCEPTION 'Scoped viewer could edit a shared instrument'; END IF;
  BEGIN
    PERFORM public.record_instrument_maintenance(shared_id, 'Read-only operation');
    RAISE EXCEPTION 'Scoped viewer could register maintenance';
  EXCEPTION WHEN no_data_found THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', outside_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(second_unit);
  IF EXISTS (SELECT FROM public.instruments WHERE id = shared_id) OR EXISTS (SELECT FROM public.instrument_events WHERE instrument_id = shared_id) THEN
    RAISE EXCEPTION 'A technician could see records from another unit in the company';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  PERFORM public.revoke_workspace_unit_member(first_unit, technician_id);
  PERFORM set_config('request.jwt.claim.sub', technician_id::text, true);
  IF EXISTS (SELECT FROM public.instruments WHERE id = shared_id) OR EXISTS (SELECT FROM public.instrument_events WHERE instrument_id = shared_id) THEN
    RAISE EXCEPTION 'Revoked member retained access to an instrument or its events';
  END IF;
END;
$$;

ROLLBACK;
