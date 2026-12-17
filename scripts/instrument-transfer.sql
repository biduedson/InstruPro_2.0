BEGIN;

CREATE TEMP TABLE transfer_accounts (key text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), role text NOT NULL);
INSERT INTO transfer_accounts (key, role) VALUES ('admin', 'admin'), ('owner', 'user'), ('viewer', 'user');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, role, key, 'Cargo de teste' FROM transfer_accounts;
GRANT SELECT ON transfer_accounts TO authenticated;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  admin_id uuid := (SELECT id FROM transfer_accounts WHERE key = 'admin');
  source_account_id uuid := (SELECT id FROM transfer_accounts WHERE key = 'owner');
  viewer_id uuid := (SELECT id FROM transfer_accounts WHERE key = 'viewer');
  target_unit uuid;
  other_unit uuid;
  movable uuid;
  duplicate uuid;
  draft_instrument uuid;
  calibrated_instrument uuid;
  original_event uuid;
  test_points jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  target_unit := public.create_workspace_organization('Empresa de teste', 'Destino');
  other_unit := public.create_workspace_unit((SELECT organization_id FROM public.workspace_units WHERE id = target_unit), 'Outra unidade');
  PERFORM public.invite_workspace_unit_member(target_unit, source_account_id, 'technician');
  PERFORM public.invite_workspace_unit_member(target_unit, viewer_id, 'viewer');

  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (target_unit, 'DUPLICATE', 'Existing unit instrument', 'Bench', 'Pressão', 0, 100, 'bar', 1);

  PERFORM set_config('request.jwt.claim.sub', source_account_id::text, true);
  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  SELECT tag, 'Personal test instrument', 'Bench', 'Pressão', 0, 100, 'bar', 1
    FROM unnest(ARRAY['MOVE', 'DUPLICATE', 'DRAFT', 'CALIBRATED']) AS tag;
  movable := (SELECT id FROM public.instruments WHERE tag = 'MOVE');
  duplicate := (SELECT id FROM public.instruments WHERE tag = 'DUPLICATE');
  draft_instrument := (SELECT id FROM public.instruments WHERE tag = 'DRAFT');
  calibrated_instrument := (SELECT id FROM public.instruments WHERE tag = 'CALIBRATED');
  PERFORM public.record_instrument_maintenance(movable, 'Original maintenance note');
  original_event := (SELECT id FROM public.instrument_events WHERE instrument_id = movable AND kind = 'maintenance');

  PERFORM public.save_calibration_execution_draft(gen_random_uuid(), NULL,
    jsonb_build_object('instrument_id', draft_instrument, 'points', '[{}]'::jsonb));
  SELECT jsonb_agg(jsonb_build_object('reference', n, 'indicated', n, 'uncertainty', 0.5, 'phase', 'As Found', 'cycle', cycle))
    INTO test_points FROM (VALUES (0), (25), (50), (75), (100)) AS samples(n)
    CROSS JOIN (VALUES ('Ascendente'), ('Descendente')) AS cycles(cycle);
  INSERT INTO public.calibrations (instrument_id, certificate_number, execution_date, technician, standard, procedure, points)
  VALUES (calibrated_instrument, 'TRANSFER-FIXTURE', (now() AT TIME ZONE 'America/Sao_Paulo')::date, 'Test', 'Test', 'Test', test_points);

  BEGIN
    PERFORM public.transfer_personal_instrument(movable, target_unit);
    RAISE EXCEPTION 'Transfer was allowed before the invitation was accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public.accept_workspace_unit_invitation(target_unit);
  BEGIN
    UPDATE public.instruments SET workspace_unit_id = target_unit WHERE id = movable;
    RAISE EXCEPTION 'A direct scope update bypassed the transfer';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'instrument_scope_immutable' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.transfer_personal_instrument(movable, other_unit);
    RAISE EXCEPTION 'Transfer was allowed to an unrelated unit';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.transfer_personal_instrument(duplicate, target_unit);
    RAISE EXCEPTION 'Duplicate TAG was accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  IF EXISTS (SELECT FROM public.instrument_events WHERE instrument_id = duplicate AND kind = 'transferred')
    OR NOT EXISTS (SELECT FROM public.instruments WHERE id = duplicate AND workspace_unit_id IS NULL) THEN
    RAISE EXCEPTION 'A conflicting transfer was partially applied';
  END IF;
  FOR duplicate IN SELECT unnest(ARRAY[draft_instrument, calibrated_instrument]) LOOP
    BEGIN
      PERFORM public.transfer_personal_instrument(duplicate, target_unit);
      RAISE EXCEPTION 'Instrument was transferred without related calibration records';
    EXCEPTION WHEN check_violation THEN
      IF SQLERRM <> 'instrument_transfer_has_calibration_records' THEN RAISE; END IF;
    END;
  END LOOP;

  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  BEGIN
    PERFORM public.transfer_personal_instrument(movable, target_unit);
    RAISE EXCEPTION 'Administrator could transfer from another personal inventory';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', source_account_id::text, true);
  PERFORM public.transfer_personal_instrument(movable, target_unit);
  PERFORM public.transfer_personal_instrument(movable, target_unit);

  PERFORM set_config('request.jwt.claim.sub', viewer_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(target_unit);
  IF NOT EXISTS (SELECT FROM public.instruments WHERE id = movable AND user_id = source_account_id AND workspace_unit_id = target_unit)
    OR NOT EXISTS (
      SELECT FROM public.instrument_events WHERE id = original_event AND instrument_id = movable
        AND workspace_unit_id = target_unit AND actor_id = source_account_id AND note = 'Original maintenance note'
    )
    OR (SELECT count(*) FROM public.instrument_events WHERE kind = 'transferred' AND instrument_id = movable) <> 1 THEN
    RAISE EXCEPTION 'Original record, event attribution, or unique transfer event was lost';
  END IF;
  IF EXISTS (SELECT FROM public.instruments WHERE id IN (draft_instrument, calibrated_instrument))
    OR EXISTS (SELECT FROM public.calibrations WHERE instrument_id = calibrated_instrument) THEN
    RAISE EXCEPTION 'Private calibration records were exposed';
  END IF;
END;
$$;

ROLLBACK;
