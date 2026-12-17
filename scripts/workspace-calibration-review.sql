BEGIN;

CREATE TEMP TABLE review_accounts (kind text PRIMARY KEY, id uuid DEFAULT gen_random_uuid(), role text NOT NULL);
INSERT INTO review_accounts (kind, role)
VALUES ('manager','admin'), ('author','user'), ('reviewer','user'), ('approver','user'), ('reader','user');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, role, kind, 'Cargo de teste' FROM review_accounts;
GRANT SELECT ON review_accounts TO authenticated;

CREATE FUNCTION pg_temp.complete_unit_review_fixture(unit_key uuid, tag text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  instrument_key uuid;
  payload jsonb;
BEGIN
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance)
  VALUES (unit_key, tag, 'Review fixture', 'Bench', 'Pressão', 0, 100, 'bar', 1)
  RETURNING id INTO instrument_key;
  SELECT jsonb_build_object('instrument_id', instrument_key, 'workspace_unit_id', unit_key,
      'execution_date', (now() AT TIME ZONE 'America/Sao_Paulo')::date,
      'technician', 'Executor', 'company', 'Fixture', 'client', 'Fixture',
      'standard', 'Manual reference', 'traceability', 'Chain', 'procedure', 'Method',
      'points', jsonb_agg(jsonb_build_object('reference', point, 'indicated', point, 'uncertainty', 0.1,
        'phase', 'As Found', 'cycle', cycle, 'signal', NULL)))
    INTO payload FROM (VALUES (0), (25), (50), (75), (100)) AS samples(point)
    CROSS JOIN (VALUES ('Ascendente'), ('Descendente')) AS cycles(cycle);
  RETURN public.finalize_calibration_execution(gen_random_uuid(), NULL, payload);
END;
$$;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  manager uuid := (SELECT id FROM review_accounts WHERE kind = 'manager');
  author uuid := (SELECT id FROM review_accounts WHERE kind = 'author');
  reviewer uuid := (SELECT id FROM review_accounts WHERE kind = 'reviewer');
  approver uuid := (SELECT id FROM review_accounts WHERE kind = 'approver');
  reader uuid := (SELECT id FROM review_accounts WHERE kind = 'reader');
  target_unit uuid;
  immediate uuid;
  pending uuid;
  rejected_key uuid;
  instrument_key uuid;
  changed integer;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', manager::text, true);
  target_unit := public.create_workspace_organization('Governance fixture', 'Lab fixture');
  PERFORM public.invite_workspace_unit_member(target_unit, author, 'technician');
  PERFORM public.invite_workspace_unit_member(target_unit, reviewer, 'reviewer');
  PERFORM public.invite_workspace_unit_member(target_unit, approver, 'approver');
  PERFORM public.invite_workspace_unit_member(target_unit, reader, 'viewer');
  PERFORM set_config('request.jwt.claim.sub', author::text, true);
  PERFORM public.accept_workspace_unit_invitation(target_unit);
  immediate := pg_temp.complete_unit_review_fixture(target_unit, 'NO-REVIEW');

  BEGIN
    PERFORM public.set_unit_calibration_review(target_unit, true);
    RAISE EXCEPTION 'Technician changed review policy';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', manager::text, true);
  PERFORM public.set_unit_calibration_review(target_unit, true);
  PERFORM set_config('request.jwt.claim.sub', author::text, true);
  pending := pg_temp.complete_unit_review_fixture(target_unit, 'REVIEW-OK');
  rejected_key := pg_temp.complete_unit_review_fixture(target_unit, 'REVIEW-REJECT');
  instrument_key := (SELECT instrument_id FROM public.calibrations WHERE id = pending);

  IF NOT EXISTS (SELECT FROM public.calibrations WHERE id = immediate AND review_state = 'released')
    OR NOT EXISTS (SELECT FROM public.calibrations WHERE id = pending AND review_state = 'pending_review' AND result = 'Aprovado')
    OR EXISTS (SELECT FROM public.instruments WHERE id = instrument_key AND last_calibration IS NOT NULL) THEN
    RAISE EXCEPTION 'Pending calibration was released or projected before approval';
  END IF;
  UPDATE public.calibrations SET review_state = 'released' WHERE id = pending;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 0 THEN RAISE EXCEPTION 'Author bypassed the transition RPC'; END IF;

  PERFORM set_config('request.jwt.claim.sub', reader::text, true);
  PERFORM public.accept_workspace_unit_invitation(target_unit);
  IF EXISTS (SELECT FROM public.calibrations WHERE id = pending)
    OR EXISTS (SELECT FROM public.calibration_review_events WHERE calibration_id = pending) THEN
    RAISE EXCEPTION 'Reader saw withheld evidence';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', approver::text, true);
  PERFORM public.accept_workspace_unit_invitation(target_unit);
  BEGIN
    PERFORM public.transition_calibration_review(pending, 'pending_approval', 'accept', 'Too early');
    RAISE EXCEPTION 'Approval skipped the review';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', reviewer::text, true);
  PERFORM public.accept_workspace_unit_invitation(target_unit);
  IF public.transition_calibration_review(pending, 'pending_review', 'accept', 'Measurements checked') <> 'pending_approval'
    OR public.transition_calibration_review(rejected_key, 'pending_review', 'reject', 'Evidence incomplete') <> 'rejected' THEN
    RAISE EXCEPTION 'The review did not make the expected transitions';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', manager::text, true);
  PERFORM public.set_unit_calibration_review(target_unit, false);
  PERFORM public.revoke_workspace_unit_member(target_unit, reviewer);
  PERFORM public.invite_workspace_unit_member(target_unit, reviewer, 'approver');
  PERFORM set_config('request.jwt.claim.sub', reviewer::text, true);
  PERFORM public.accept_workspace_unit_invitation(target_unit);
  BEGIN
    PERFORM public.transition_calibration_review(pending, 'pending_approval', 'accept', 'Role changed');
    RAISE EXCEPTION 'Reviewer approved the same execution after a role change';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'calibration_review_independence_required' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', approver::text, true);
  IF public.transition_calibration_review(pending, 'pending_approval', 'accept', 'Independent approval') <> 'released' THEN
    RAISE EXCEPTION 'Approval failed to release the calibration';
  END IF;
  IF NOT EXISTS (SELECT FROM public.instruments WHERE id = instrument_key AND last_calibration IS NOT NULL) THEN
    RAISE EXCEPTION 'The released calibration did not update the instrument';
  END IF;
  IF (SELECT count(*) FROM public.calibration_review_events WHERE calibration_id = pending) <> 3
    OR NOT EXISTS (SELECT FROM public.calibration_review_events WHERE calibration_id = pending
      AND action = 'approve' AND actor_id = approver AND reason = 'Independent approval'
      AND from_state = 'pending_approval' AND to_state = 'released') THEN
    RAISE EXCEPTION 'Audit history is incomplete';
  END IF;
  BEGIN
    DELETE FROM public.calibration_review_events WHERE calibration_id = pending;
    RAISE EXCEPTION 'A user deleted audit history';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', reader::text, true);
  IF NOT EXISTS (SELECT FROM public.calibrations WHERE id = pending AND review_state = 'released')
    OR EXISTS (SELECT FROM public.calibrations WHERE id = rejected_key) THEN
    RAISE EXCEPTION 'Final certificate visibility is incorrect';
  END IF;
END;
$$;

ROLLBACK;
