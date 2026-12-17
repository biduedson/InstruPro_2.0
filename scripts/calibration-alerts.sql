BEGIN;

CREATE TEMP TABLE alert_fixture (key text PRIMARY KEY, id uuid NOT NULL DEFAULT gen_random_uuid());
INSERT INTO alert_fixture (key) VALUES ('admin'), ('recipient'), ('escalation'), ('outsider');
INSERT INTO public.profiles (id, role, display_name, job_title) SELECT id, CASE WHEN key = 'admin' THEN 'admin' ELSE 'user' END, key, 'Cargo de teste' FROM alert_fixture;
INSERT INTO auth.users (id, email, email_confirmed_at)
  SELECT id, 'alert-fixture-' || id || '@example.test', clock_timestamp() FROM alert_fixture WHERE key = 'recipient';
GRANT ALL ON alert_fixture TO authenticated, service_role;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  admin_id uuid := (SELECT id FROM alert_fixture WHERE key = 'admin');
  recipient_id uuid := (SELECT id FROM alert_fixture WHERE key = 'recipient');
  escalated_id uuid := (SELECT id FROM alert_fixture WHERE key = 'escalation');
  outsider_id uuid := (SELECT id FROM alert_fixture WHERE key = 'outsider');
  unit_key uuid;
  other_unit uuid;
  today date := (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  unit_key := public.create_workspace_organization('Alert fixture', 'Calibration reminders');
  other_unit := public.create_workspace_organization('Other alert fixture', 'Other reminders');
  INSERT INTO alert_fixture (key, id) VALUES ('unit', unit_key);
  PERFORM public.invite_workspace_unit_member(unit_key, recipient_id, 'technician');
  PERFORM public.invite_workspace_unit_member(unit_key, escalated_id, 'technician');

  BEGIN
    PERFORM public.save_calibration_alert_policy(unit_key, 0, true, true, 30, 7, 7, ARRAY[recipient_id], '{}');
    RAISE EXCEPTION 'Pending member was used as a recipient';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', recipient_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);
  BEGIN
    PERFORM public.save_calibration_alert_policy(unit_key, 0, true, true, 30, 7, 7, ARRAY[recipient_id], '{}');
    RAISE EXCEPTION 'Viewer changed the alert policy';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.generate_calibration_alerts();
    RAISE EXCEPTION 'A viewer ran the worker';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', escalated_id::text, true);
  PERFORM public.accept_workspace_unit_invitation(unit_key);

  PERFORM set_config('request.jwt.claim.sub', admin_id::text, true);
  PERFORM public.save_calibration_alert_policy(unit_key, 0, true, true, 30, 7, 7, ARRAY[recipient_id], ARRAY[escalated_id]);
  BEGIN
    PERFORM public.save_calibration_alert_policy(unit_key, 0, true, false, 5, 2, 1, ARRAY[recipient_id], '{}');
    RAISE EXCEPTION 'Stale policy update was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance, next_calibration, last_result)
  SELECT unit_key, samples.tag, 'Fixture', 'Lab', 'Pressão', 0, 100, 'bar', 1,
    today + samples.offset_days, samples.result
  FROM (VALUES
    ('ALERT-OPEN', 30, 'Aprovado'), ('ALERT-OUTSIDE', 31, 'Aprovado'), ('ALERT-TODAY', 0, 'Aprovado'),
    ('ALERT-OVERDUE', -1, 'Aprovado'), ('ALERT-ESCALATE', -7, 'Aprovado'),
    ('ALERT-REPROVADO', 2, 'Reprovado'), ('ALERT-UNDATED', NULL, 'Aprovado')
  ) AS samples(tag, offset_days, result);
  INSERT INTO public.instruments (workspace_unit_id, tag, description, area, variable, range_min, range_max, unit, tolerance, next_calibration)
  VALUES (other_unit, 'ALERT-OTHER', 'Fixture', 'Lab', 'Pressão', 0, 100, 'bar', 1, today);

  PERFORM set_config('request.jwt.claim.sub', outsider_id::text, true);
  BEGIN
    PERFORM public.list_calibration_alert_recipients(unit_key);
    RAISE EXCEPTION 'An outsider accessed the recipient directory';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  added integer;
BEGIN
  added := public.generate_calibration_alerts();
  IF added <> 10 THEN RAISE EXCEPTION 'Expected ten deliveries, got %', added; END IF;
  added := public.generate_calibration_alerts();
  IF added <> 0 THEN RAISE EXCEPTION 'A repeated worker run duplicated deliveries'; END IF;
END;
$$;

DO $$
DECLARE
  item record;
BEGIN
  SELECT * INTO STRICT item FROM public.claim_calibration_alert_email();
  INSERT INTO alert_fixture (key, id) VALUES ('claim', item.id), ('token', item.claim_token);
  IF public.finish_calibration_alert_email(item.id, gen_random_uuid(), 'accepted', 'fake-receipt') THEN
    RAISE EXCEPTION 'A stale lease acknowledged an email';
  END IF;
  IF NOT public.finish_calibration_alert_email(item.id, item.claim_token, 'retry', NULL, 'provider_http_429') THEN
    RAISE EXCEPTION 'Worker could not schedule a retry';
  END IF;
END;
$$;

RESET ROLE;
UPDATE public.calibration_alert_deliveries
  SET next_attempt_at = statement_timestamp() - interval '1 hour'
  WHERE id = (SELECT id FROM alert_fixture WHERE key = 'claim');

SET LOCAL ROLE service_role;
DO $$
DECLARE
  second_claim record;
  remaining record;
BEGIN
  SELECT * INTO STRICT second_claim FROM public.claim_calibration_alert_email();
  IF second_claim.id <> (SELECT id FROM alert_fixture WHERE key = 'claim')
    OR second_claim.claim_token = (SELECT id FROM alert_fixture WHERE key = 'token') THEN
    RAISE EXCEPTION 'Retry did not renew the lease for the same delivery';
  END IF;
  IF NOT public.finish_calibration_alert_email(second_claim.id, second_claim.claim_token, 'accepted', 'fixture-receipt') THEN
    RAISE EXCEPTION 'Worker could not acknowledge provider acceptance';
  END IF;
  FOR iteration IN 1..8 LOOP
    SELECT * INTO remaining FROM public.claim_calibration_alert_email();
    EXIT WHEN NOT FOUND;
    PERFORM public.finish_calibration_alert_email(remaining.id, remaining.claim_token, 'failed', NULL, 'provider_http_400');
  END LOOP;
END;
$$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  unit_key uuid := (SELECT id FROM alert_fixture WHERE key = 'unit');
  item_id uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', (SELECT id::text FROM alert_fixture WHERE key = 'admin'), true);
  IF (SELECT count(*) FROM public.calibration_alert_deliveries WHERE workspace_unit_id = unit_key) <> 10
    OR NOT EXISTS (SELECT FROM public.calibration_alert_deliveries WHERE provider_receipt = 'fixture-receipt'
      AND state = 'accepted' AND attempts = 2 AND delivered_at IS NOT NULL)
    OR NOT EXISTS (SELECT FROM public.calibration_alert_deliveries
      WHERE channel = 'email' AND state = 'failed' AND failure_code = 'email_unavailable')
    OR EXISTS (SELECT FROM public.calibration_alert_deliveries WHERE instrument_tag IN ('ALERT-OUTSIDE', 'ALERT-UNDATED', 'ALERT-REPROVADO', 'ALERT-OTHER')) THEN
    RAISE EXCEPTION 'Delivery outcomes or deadline classification are incorrect';
  END IF;
  SELECT id INTO STRICT item_id FROM public.calibration_alert_deliveries
    WHERE channel = 'in_app' AND instrument_tag = 'ALERT-TODAY';
  PERFORM public.mark_calibration_alert_read(item_id);
  IF EXISTS (SELECT FROM public.calibration_alert_deliveries WHERE id = item_id AND read_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Unit administrator marked another account alert as read';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', (SELECT id::text FROM alert_fixture WHERE key = 'recipient'), true);
  IF (SELECT count(*) FROM public.calibration_alert_deliveries WHERE workspace_unit_id = unit_key) <> 4 THEN
    RAISE EXCEPTION 'Recipient could see someone else or their email history';
  END IF;
  PERFORM public.mark_calibration_alert_read(item_id);
  IF NOT EXISTS (SELECT FROM public.calibration_alert_deliveries WHERE id = item_id AND read_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Recipient could not acknowledge their alert';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', (SELECT id::text FROM alert_fixture WHERE key = 'escalation'), true);
  IF (SELECT count(*) FROM public.calibration_alert_deliveries WHERE stage = 'escalated' AND channel = 'in_app') <> 1
    OR EXISTS (SELECT FROM public.calibration_alert_deliveries WHERE stage <> 'escalated') THEN
    RAISE EXCEPTION 'Escalation was not scoped to its configured recipient';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', (SELECT id::text FROM alert_fixture WHERE key = 'outsider'), true);
  IF EXISTS (SELECT FROM public.calibration_alert_deliveries) OR EXISTS (SELECT FROM public.calibration_alert_policies) THEN
    RAISE EXCEPTION 'Alert data leaked across units';
  END IF;
END;
$$;

RESET ROLE;
UPDATE public.calibration_alert_deliveries SET alert_on = alert_on - 7 WHERE instrument_tag = 'ALERT-TODAY';
SET LOCAL ROLE service_role;
DO $$
BEGIN
  IF public.generate_calibration_alerts() <> 2 THEN
    RAISE EXCEPTION 'An alert did not repeat when its configured interval elapsed';
  END IF;
END;
$$;

ROLLBACK;
