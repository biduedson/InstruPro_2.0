BEGIN;

CREATE TABLE public.calibration_alert_policies (
  workspace_unit_id uuid PRIMARY KEY REFERENCES public.workspace_units(id),
  enabled boolean NOT NULL DEFAULT false,
  email_enabled boolean NOT NULL DEFAULT false,
  lead_days integer NOT NULL DEFAULT 30 CHECK (lead_days BETWEEN 0 AND 30),
  repeat_days integer NOT NULL DEFAULT 7 CHECK (repeat_days BETWEEN 1 AND 30),
  escalation_days integer NOT NULL DEFAULT 7 CHECK (escalation_days BETWEEN 1 AND 90),
  recipients uuid[] NOT NULL DEFAULT '{}',
  escalations uuid[] NOT NULL DEFAULT '{}',
  version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_by uuid NOT NULL REFERENCES public.profiles(id),
  CHECK (NOT enabled OR cardinality(recipients) > 0)
);

CREATE TABLE public.calibration_alert_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_unit_id uuid NOT NULL REFERENCES public.workspace_units(id),
  instrument_id uuid REFERENCES public.instruments(id) ON DELETE SET NULL,
  instrument_tag text NOT NULL,
  recipient_id uuid NOT NULL REFERENCES public.profiles(id),
  recipient_label text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('in_app', 'email')),
  stage text NOT NULL CHECK (stage IN ('upcoming', 'overdue', 'escalated')),
  due_on date NOT NULL,
  alert_on date NOT NULL,
  state text NOT NULL CHECK (state IN ('delivered', 'queued', 'sending', 'retry', 'accepted', 'failed', 'canceled')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  delivered_at timestamptz,
  read_at timestamptz,
  claim_token uuid,
  provider_receipt text,
  failure_code text,
  CONSTRAINT calibration_alert_delivery_unique UNIQUE (instrument_id, recipient_id, channel, stage, due_on, alert_on)
);

CREATE INDEX calibration_alert_inbox ON public.calibration_alert_deliveries (recipient_id, alert_on DESC, id)
  WHERE channel = 'in_app';
CREATE INDEX calibration_alert_unit_history ON public.calibration_alert_deliveries (workspace_unit_id, alert_on DESC, id);
CREATE INDEX calibration_alert_queue ON public.calibration_alert_deliveries (next_attempt_at, id)
  WHERE channel = 'email' AND state IN ('queued', 'sending', 'retry');

ALTER TABLE public.calibration_alert_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calibration_alert_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.calibration_alert_policies, public.calibration_alert_deliveries FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.calibration_alert_policies TO authenticated;
GRANT SELECT (id, workspace_unit_id, instrument_id, instrument_tag, recipient_id, recipient_label, channel, stage,
  due_on, alert_on, state, attempts, created_at, delivered_at, read_at, provider_receipt, failure_code)
  ON public.calibration_alert_deliveries TO authenticated;

CREATE POLICY calibration_alert_policy_read ON public.calibration_alert_policies FOR SELECT TO authenticated
  USING (workspace_private.manages_unit(workspace_unit_id, false));
CREATE POLICY calibration_alert_delivery_read ON public.calibration_alert_deliveries FOR SELECT TO authenticated
  USING (workspace_private.can_use_instrument_unit(workspace_unit_id, false) AND (
    workspace_private.manages_unit(workspace_unit_id, false) OR (channel = 'in_app' AND recipient_id = auth.uid())
  ));

CREATE FUNCTION workspace_private.alert_members(target_unit uuid)
RETURNS TABLE (account_id uuid, label text) LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT profile.id, coalesce(nullif(btrim(profile.display_name), ''), 'Conta ' || left(profile.id::text, 8))
  FROM public.profiles AS profile
  WHERE profile.id IN (
    SELECT organization.created_by FROM public.workspace_units AS unit
    JOIN public.workspace_organizations AS organization ON organization.id = unit.organization_id
    WHERE unit.id = target_unit
    UNION
    SELECT member.account_id FROM public.workspace_unit_members AS member
    WHERE member.unit_id = target_unit AND member.accepted_at IS NOT NULL
  );
$$;

CREATE FUNCTION public.list_calibration_alert_recipients(target_unit uuid)
RETURNS TABLE (account_id uuid, label text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'calibration_alert_forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT member.account_id, member.label FROM workspace_private.alert_members(target_unit) AS member
    ORDER BY member.label, member.account_id;
END;
$$;

CREATE FUNCTION public.save_calibration_alert_policy(
  target_unit uuid, expected_version integer, turn_on boolean, send_email boolean, advance_days integer,
  every_days integer, escalate_days integer, notify_members uuid[], escalate_members uuid[]
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  previous_version integer;
BEGIN
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'calibration_alert_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.workspace_units WHERE id = target_unit FOR NO KEY UPDATE;
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'calibration_alert_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT version INTO previous_version FROM public.calibration_alert_policies WHERE workspace_unit_id = target_unit;
  IF coalesce(previous_version, 0) IS DISTINCT FROM expected_version THEN
    RAISE EXCEPTION 'calibration_alert_policy_changed' USING ERRCODE = '23514';
  END IF;
  IF notify_members IS NULL OR escalate_members IS NULL
    OR cardinality(notify_members) > 100 OR cardinality(escalate_members) > 100
    OR EXISTS (
      SELECT account_id FROM unnest(notify_members || escalate_members) AS requested(account_id)
      EXCEPT SELECT member.account_id FROM workspace_private.alert_members(target_unit) AS member
    ) THEN
    RAISE EXCEPTION 'calibration_alert_invalid_recipients' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.calibration_alert_policies (workspace_unit_id, enabled, email_enabled, lead_days,
    repeat_days, escalation_days, recipients, escalations, version, updated_by)
  VALUES (target_unit, turn_on, send_email, advance_days, every_days, escalate_days,
    ARRAY(SELECT DISTINCT unnest(notify_members)), ARRAY(SELECT DISTINCT unnest(escalate_members)), expected_version + 1, auth.uid())
  ON CONFLICT (workspace_unit_id) DO UPDATE SET enabled = excluded.enabled, email_enabled = excluded.email_enabled,
    lead_days = excluded.lead_days, repeat_days = excluded.repeat_days, escalation_days = excluded.escalation_days,
    recipients = excluded.recipients, escalations = excluded.escalations, version = excluded.version,
    updated_at = clock_timestamp(), updated_by = excluded.updated_by;
END;
$$;

CREATE FUNCTION public.mark_calibration_alert_read(target_alert uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.calibration_alert_deliveries SET read_at = coalesce(read_at, clock_timestamp())
    WHERE id = target_alert AND recipient_id = auth.uid() AND channel = 'in_app'
      AND workspace_private.can_use_instrument_unit(workspace_unit_id, false);
$$;

CREATE FUNCTION public.generate_calibration_alerts()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  today date := (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date;
  added integer;
BEGIN
  -- The lock serializes recurrence checks across worker instances.
  PERFORM pg_advisory_xact_lock(4590520366235);
  UPDATE public.calibration_alert_deliveries SET state = 'failed', failure_code = 'expired', claim_token = NULL
    WHERE channel = 'email' AND state IN ('queued', 'retry', 'sending') AND next_attempt_at <= statement_timestamp()
      AND created_at <= statement_timestamp() - interval '22 hours';
  WITH candidates AS (
    SELECT policy.workspace_unit_id, instrument.id AS instrument_id, instrument.tag, instrument.next_calibration AS due_on,
      member.account_id, member.label, target.stage, channel.kind, policy.repeat_days
    FROM public.calibration_alert_policies AS policy
    JOIN public.instruments AS instrument ON instrument.workspace_unit_id = policy.workspace_unit_id
      AND instrument.next_calibration <= today + policy.lead_days AND instrument.last_result IS DISTINCT FROM 'Reprovado'
    CROSS JOIN LATERAL (
      SELECT unnest(policy.recipients) AS account_id,
        CASE WHEN instrument.next_calibration < today THEN 'overdue' ELSE 'upcoming' END AS stage
      UNION ALL
      SELECT unnest(policy.escalations), 'escalated' WHERE instrument.next_calibration <= today - policy.escalation_days
    ) AS target
    JOIN LATERAL workspace_private.alert_members(policy.workspace_unit_id) AS member ON member.account_id = target.account_id
    CROSS JOIN LATERAL (SELECT 'in_app' AS kind UNION ALL SELECT 'email' WHERE policy.email_enabled) AS channel
    WHERE policy.enabled
  )
  INSERT INTO public.calibration_alert_deliveries (workspace_unit_id, instrument_id, instrument_tag, recipient_id, recipient_label,
    channel, stage, due_on, alert_on, state, delivered_at)
  SELECT candidate.workspace_unit_id, candidate.instrument_id, candidate.tag, candidate.account_id, candidate.label,
    candidate.kind, candidate.stage, candidate.due_on, today,
    CASE WHEN candidate.kind = 'in_app' THEN 'delivered' ELSE 'queued' END,
    CASE WHEN candidate.kind = 'in_app' THEN clock_timestamp() END
  FROM candidates AS candidate
  WHERE NOT EXISTS (
    SELECT FROM public.calibration_alert_deliveries AS previous
    WHERE previous.instrument_id = candidate.instrument_id AND previous.recipient_id = candidate.account_id
      AND previous.channel = candidate.kind AND previous.stage = candidate.stage AND previous.due_on = candidate.due_on
      AND previous.alert_on > today - candidate.repeat_days
  )
  ON CONFLICT (instrument_id, recipient_id, channel, stage, due_on, alert_on) DO NOTHING;
  GET DIAGNOSTICS added = ROW_COUNT;
  RETURN added;
END;
$$;

CREATE FUNCTION public.claim_calibration_alert_email()
RETURNS TABLE (id uuid, claim_token uuid, recipient_email text, instrument_tag text, stage text, due_on date)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item public.calibration_alert_deliveries;
  today date := (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date;
  email_address text;
BEGIN
  FOR step IN 1..25 LOOP
    SELECT * INTO item FROM public.calibration_alert_deliveries AS delivery
      WHERE delivery.channel = 'email' AND delivery.state IN ('queued', 'retry', 'sending')
        AND delivery.next_attempt_at <= statement_timestamp()
      ORDER BY delivery.next_attempt_at, delivery.id FOR UPDATE SKIP LOCKED LIMIT 1;
    IF NOT FOUND THEN RETURN; END IF;

    IF item.attempts >= 3 OR item.created_at <= statement_timestamp() - interval '22 hours' THEN
      UPDATE public.calibration_alert_deliveries AS delivery
        SET state = 'failed', failure_code = 'expired', claim_token = NULL WHERE delivery.id = item.id;
      CONTINUE;
    END IF;
    IF NOT EXISTS (
      SELECT FROM public.calibration_alert_policies AS policy
      JOIN public.instruments AS instrument ON instrument.id = item.instrument_id AND instrument.workspace_unit_id = policy.workspace_unit_id
      JOIN LATERAL workspace_private.alert_members(policy.workspace_unit_id) AS member ON member.account_id = item.recipient_id
      WHERE policy.workspace_unit_id = item.workspace_unit_id AND policy.enabled AND policy.email_enabled
        AND instrument.next_calibration = item.due_on AND instrument.last_result IS DISTINCT FROM 'Reprovado'
        AND CASE item.stage
          WHEN 'escalated' THEN item.recipient_id = ANY(policy.escalations) AND item.due_on <= today - policy.escalation_days
          WHEN 'overdue' THEN item.recipient_id = ANY(policy.recipients) AND item.due_on < today
          ELSE item.recipient_id = ANY(policy.recipients) AND item.due_on BETWEEN today AND today + policy.lead_days
        END
    ) THEN
      UPDATE public.calibration_alert_deliveries AS delivery
        SET state = 'canceled', failure_code = 'outdated', claim_token = NULL WHERE delivery.id = item.id;
      CONTINUE;
    END IF;
    SELECT nullif(btrim(account.email), '') INTO email_address FROM auth.users AS account
      WHERE account.id = item.recipient_id AND account.email_confirmed_at IS NOT NULL;
    IF email_address IS NULL THEN
      UPDATE public.calibration_alert_deliveries AS delivery
        SET state = 'failed', failure_code = 'email_unavailable', claim_token = NULL WHERE delivery.id = item.id;
      CONTINUE;
    END IF;

    RETURN QUERY UPDATE public.calibration_alert_deliveries AS delivery
      SET state = 'sending', attempts = delivery.attempts + 1, claim_token = gen_random_uuid(),
        next_attempt_at = statement_timestamp() + interval '2 minutes'
      WHERE delivery.id = item.id
      RETURNING delivery.id, delivery.claim_token, email_address, delivery.instrument_tag, delivery.stage, delivery.due_on;
    RETURN;
  END LOOP;
END;
$$;

CREATE FUNCTION public.finish_calibration_alert_email(
  target_alert uuid, token uuid, outcome text, receipt text DEFAULT NULL, reason text DEFAULT NULL
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF outcome IS NULL OR outcome NOT IN ('accepted', 'retry', 'failed')
    OR (outcome = 'accepted' AND nullif(btrim(receipt), '') IS NULL)
    OR char_length(receipt) > 120 OR char_length(reason) > 40 THEN
    RAISE EXCEPTION 'calibration_alert_invalid_outcome' USING ERRCODE = '22023';
  END IF;
  UPDATE public.calibration_alert_deliveries AS delivery
    SET state = CASE WHEN outcome = 'retry' AND delivery.attempts >= 3 THEN 'failed' ELSE outcome END,
      provider_receipt = CASE WHEN outcome = 'accepted' THEN receipt END,
      delivered_at = CASE WHEN outcome = 'accepted' THEN clock_timestamp() END,
      failure_code = CASE WHEN outcome <> 'accepted' THEN reason END,
      next_attempt_at = clock_timestamp() + CASE WHEN delivery.attempts = 1 THEN interval '5 minutes' ELSE interval '15 minutes' END,
      claim_token = NULL
    WHERE delivery.id = target_alert AND delivery.channel = 'email' AND delivery.state = 'sending' AND delivery.claim_token = token;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION workspace_private.alert_members(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_calibration_alert_recipients(uuid),
  public.save_calibration_alert_policy(uuid, integer, boolean, boolean, integer, integer, integer, uuid[], uuid[]),
  public.mark_calibration_alert_read(uuid), public.generate_calibration_alerts(), public.claim_calibration_alert_email(),
  public.finish_calibration_alert_email(uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_calibration_alert_recipients(uuid),
  public.save_calibration_alert_policy(uuid, integer, boolean, boolean, integer, integer, integer, uuid[], uuid[]),
  public.mark_calibration_alert_read(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_calibration_alerts(), public.claim_calibration_alert_email(),
  public.finish_calibration_alert_email(uuid, uuid, text, text, text) TO service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
