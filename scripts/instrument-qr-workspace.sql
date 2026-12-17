BEGIN;

CREATE TEMP TABLE qr_accounts (label text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), role text NOT NULL);
INSERT INTO qr_accounts (label, role) VALUES
  ('alpha','admin'), ('beta','admin'), ('operator','user'), ('reader','user'), ('other_unit','user');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, role, label, 'Cargo de teste' FROM qr_accounts;
GRANT SELECT ON qr_accounts TO authenticated;

CREATE FUNCTION pg_temp.record_qr_calibration(unit_key uuid, instrument_key uuid, executed_on date)
RETURNS uuid LANGUAGE sql AS $$
  SELECT public.finalize_calibration_execution(gen_random_uuid(), NULL, jsonb_build_object(
    'instrument_id', instrument_key, 'workspace_unit_id', unit_key, 'execution_date', executed_on,
    'technician', 'Fixture operator', 'company', 'Fixture', 'client', 'Fixture',
    'standard', 'Manual standard', 'traceability', 'Chain', 'procedure', 'Comparison',
    'points', jsonb_agg(jsonb_build_object('reference', point, 'indicated', point, 'uncertainty', 0.1,
      'phase', 'As Found', 'cycle', cycle, 'signal', NULL))
  )) FROM (VALUES (0),(25),(50),(75),(100)) AS samples(point)
    CROSS JOIN (VALUES ('Ascendente'),('Descendente')) AS cycles(cycle);
$$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  alpha_id uuid := (SELECT id FROM qr_accounts WHERE label = 'alpha');
  beta_id uuid := (SELECT id FROM qr_accounts WHERE label = 'beta');
  operator_id uuid := (SELECT id FROM qr_accounts WHERE label = 'operator');
  reader_id uuid := (SELECT id FROM qr_accounts WHERE label = 'reader');
  other_unit_id uuid := (SELECT id FROM qr_accounts WHERE label = 'other_unit');
  unit_alpha uuid;
  unit_sibling uuid;
  unit_beta uuid;
  organization_alpha uuid;
  instrument_alpha uuid;
  instrument_sibling uuid;
  instrument_beta uuid;
  moved_instrument uuid;
  historical_calibration uuid;
  sibling_calibration uuid;
  beta_calibration uuid;
  pending_calibration uuid;
  today date := (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', alpha_id::text, true);
  unit_alpha := public.create_workspace_organization('QR Alpha', 'Operations');
  SELECT organization_id INTO STRICT organization_alpha FROM public.workspace_units WHERE id = unit_alpha;
  unit_sibling := public.create_workspace_unit(organization_alpha, 'Maintenance');
  PERFORM public.invite_workspace_unit_member(unit_alpha, operator_id, 'technician');
  PERFORM public.invite_workspace_unit_member(unit_alpha, reader_id, 'viewer');
  PERFORM public.invite_workspace_unit_member(unit_sibling, other_unit_id, 'technician');

  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_sibling, 'QR-SAME-TAG', 'Maintenance asset', 'Lab', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO instrument_sibling;
  sibling_calibration := pg_temp.record_qr_calibration(unit_sibling, instrument_sibling, today - 1);
  PERFORM public.set_unit_calibration_review(unit_alpha, true);

  PERFORM set_config('request.jwt.claim.sub', beta_id::text, true);
  unit_beta := public.create_workspace_organization('QR Beta', 'Operations');
  PERFORM public.invite_workspace_unit_member(unit_beta, operator_id, 'viewer');
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_beta, 'QR-SAME-TAG', 'Beta asset', 'Lab', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO instrument_beta;
  beta_calibration := pg_temp.record_qr_calibration(unit_beta, instrument_beta, today - 1);
  IF EXISTS (SELECT FROM public.instruments WHERE id = instrument_sibling)
    OR EXISTS (SELECT FROM public.calibrations WHERE id = sibling_calibration) THEN
    RAISE EXCEPTION 'An organization owner accessed the other organization';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', operator_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_alpha);
  PERFORM public.accept_workspace_unit_invitation(unit_beta);
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_alpha, 'QR-SAME-TAG', 'Alpha asset', 'Lab', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO instrument_alpha;
  pending_calibration := pg_temp.record_qr_calibration(unit_alpha, instrument_alpha, today);
  IF (SELECT count(*) FROM public.instruments WHERE tag = 'QR-SAME-TAG') <> 2
    OR EXISTS (SELECT FROM public.instruments WHERE id = instrument_sibling)
    OR EXISTS (SELECT FROM public.calibrations WHERE id = sibling_calibration)
    OR NOT EXISTS (SELECT FROM public.calibrations WHERE id = beta_calibration AND instrument_id = instrument_beta
      AND workspace_unit_id = unit_beta AND review_state = 'released')
    OR NOT EXISTS (SELECT FROM public.calibrations WHERE id = pending_calibration AND review_state = 'pending_review')
    OR EXISTS (SELECT FROM public.calibrations WHERE instrument_id = instrument_alpha AND review_state = 'released')
    OR NOT public.can_operate_instrument_scope(unit_alpha) OR public.can_operate_instrument_scope(unit_beta) THEN
    RAISE EXCEPTION 'Unit identity, role independence or released-history filter failed';
  END IF;

  INSERT INTO public.instruments (tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES ('QR-MOVED', 'Transfer asset', 'Lab', 'Pressão', 0, 100, 'bar', 1) RETURNING id INTO moved_instrument;
  historical_calibration := pg_temp.record_qr_calibration(NULL, moved_instrument, today - 2);
  BEGIN
    PERFORM public.transfer_personal_instrument(moved_instrument, unit_beta, true);
    RAISE EXCEPTION 'A read-only membership accepted an instrument transfer';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM public.transfer_personal_instrument(moved_instrument, unit_alpha, true);
  IF NOT EXISTS (SELECT FROM public.instruments WHERE id = moved_instrument AND workspace_unit_id = unit_alpha
      AND next_calibration IS NOT NULL)
    OR NOT EXISTS (SELECT FROM public.calibrations WHERE id = historical_calibration AND instrument_id = moved_instrument
      AND workspace_unit_id = unit_alpha AND review_state = 'released')
    OR EXISTS (SELECT FROM public.calibrations WHERE instrument_id = moved_instrument AND workspace_unit_id IS NULL) THEN
    RAISE EXCEPTION 'A transferred instrument lost its link identity, history or schedule';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', reader_id::text, true);
  IF EXISTS (SELECT FROM public.instruments WHERE id = moved_instrument)
    OR EXISTS (SELECT FROM public.calibrations WHERE id = historical_calibration) THEN
    RAISE EXCEPTION 'A pending invitation granted access';
  END IF;
  PERFORM public.accept_workspace_unit_invitation(unit_alpha);
  IF NOT EXISTS (SELECT FROM public.instruments WHERE id = moved_instrument)
    OR NOT EXISTS (SELECT FROM public.calibrations WHERE id = historical_calibration)
    OR EXISTS (SELECT FROM public.calibrations WHERE id = pending_calibration) THEN
    RAISE EXCEPTION 'A reader did not get the expected released evidence';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', other_unit_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_sibling);
  IF EXISTS (SELECT FROM public.instruments WHERE id IN (instrument_alpha, instrument_beta, moved_instrument))
    OR EXISTS (SELECT FROM public.calibrations WHERE id IN (historical_calibration, beta_calibration, pending_calibration))
    OR NOT EXISTS (SELECT FROM public.instruments WHERE id = instrument_sibling) THEN
    RAISE EXCEPTION 'A different unit accessed a scanned instrument';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', alpha_id::text, true);
  PERFORM public.revoke_workspace_unit_member(unit_alpha, reader_id);
  IF NOT EXISTS (SELECT FROM public.instruments WHERE id = moved_instrument)
    OR NOT EXISTS (SELECT FROM public.instruments WHERE id = instrument_sibling) THEN
    RAISE EXCEPTION 'Organization ownership did not cover its own units';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', reader_id::text, true);
  IF EXISTS (SELECT FROM public.instruments WHERE id = moved_instrument)
    OR EXISTS (SELECT FROM public.calibrations WHERE id = historical_calibration) THEN
    RAISE EXCEPTION 'A revoked member kept access through the same persisted identity';
  END IF;
END;
$$;

ROLLBACK;
