BEGIN;

CREATE TABLE public.work_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  workspace_unit_id uuid NOT NULL REFERENCES public.workspace_units(id),
  instrument_id uuid NOT NULL REFERENCES public.instruments(id),
  instrument_tag text NOT NULL,
  requester_id uuid NOT NULL REFERENCES public.profiles(id),
  requester_name text NOT NULL,
  executor_id uuid REFERENCES public.profiles(id),
  executor_name text,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 2000),
  priority text NOT NULL CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  due_on date NOT NULL,
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'in_progress', 'awaiting_approval', 'completed', 'canceled')),
  calibration_id uuid REFERENCES public.calibrations(id),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT work_order_calibration_required CHECK (state NOT IN ('awaiting_approval', 'completed') OR calibration_id IS NOT NULL),
  CONSTRAINT work_order_executor_required CHECK (state NOT IN ('in_progress', 'awaiting_approval', 'completed') OR executor_id IS NOT NULL)
);

CREATE INDEX work_orders_by_unit ON public.work_orders (workspace_unit_id, number DESC);
CREATE UNIQUE INDEX work_orders_active_calibration ON public.work_orders (calibration_id)
  WHERE calibration_id IS NOT NULL AND state <> 'canceled';

CREATE TABLE public.work_order_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  work_order_id uuid NOT NULL REFERENCES public.work_orders(id),
  actor_id uuid NOT NULL REFERENCES public.profiles(id),
  actor_name text NOT NULL,
  action text NOT NULL CHECK (action IN ('create', 'assign', 'start', 'submit', 'approve', 'return', 'cancel', 'attach')),
  note text NOT NULL DEFAULT '',
  calibration_id uuid REFERENCES public.calibrations(id),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX work_order_events_by_order ON public.work_order_events (work_order_id, id DESC);

CREATE TABLE public.work_order_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_id uuid NOT NULL REFERENCES public.work_orders(id),
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id),
  file_name text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 160 AND file_name !~ '[[:cntrl:]]'),
  mime_type text NOT NULL CHECK (mime_type IN ('application/pdf', 'image/png', 'image/jpeg')),
  content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 2097152),
  size_bytes integer GENERATED ALWAYS AS (octet_length(content)) STORED,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX work_order_attachments_by_order ON public.work_order_attachments (work_order_id, created_at);

ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_order_attachments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.work_orders, public.work_order_events, public.work_order_attachments FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.work_orders, public.work_order_events TO authenticated;
GRANT SELECT (id, work_order_id, uploaded_by, file_name, mime_type, size_bytes, created_at)
  ON public.work_order_attachments TO authenticated;

CREATE POLICY work_orders_read ON public.work_orders FOR SELECT TO authenticated
  USING (workspace_private.can_use_instrument_unit(workspace_unit_id, false));
CREATE POLICY work_order_events_read ON public.work_order_events FOR SELECT TO authenticated
  USING (EXISTS (SELECT FROM public.work_orders WHERE id = work_order_id));
CREATE POLICY work_order_attachments_read ON public.work_order_attachments FOR SELECT TO authenticated
  USING (EXISTS (SELECT FROM public.work_orders WHERE id = work_order_id));

CREATE FUNCTION workspace_private.work_order_executors(target_unit uuid)
RETURNS TABLE (account_id uuid, label text) LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT profile.id, coalesce(nullif(btrim(profile.display_name), ''), profile.id::text)
  FROM public.profiles AS profile
  WHERE profile.id IN (
    SELECT organization.created_by
    FROM public.workspace_units AS unit JOIN public.workspace_organizations AS organization ON organization.id = unit.organization_id
    WHERE unit.id = target_unit
    UNION
    SELECT member.account_id FROM public.workspace_unit_members AS member
    WHERE member.unit_id = target_unit AND member.accepted_at IS NOT NULL AND member.role IN ('admin', 'technician')
  );
$$;

CREATE FUNCTION public.list_work_order_executors(target_unit uuid)
RETURNS TABLE (account_id uuid, label text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT workspace_private.can_use_instrument_unit(target_unit, true) THEN
    RAISE EXCEPTION 'work_order_forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT candidate.account_id, candidate.label FROM workspace_private.work_order_executors(target_unit) AS candidate
    ORDER BY candidate.label, candidate.account_id;
END;
$$;

CREATE FUNCTION workspace_private.log_work_order_change(
  target_order uuid, change_type text, change_note text, linked_calibration uuid DEFAULT NULL
)
RETURNS void LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO public.work_order_events (work_order_id, actor_id, actor_name, action, note, calibration_id)
  SELECT target_order, profile.id, coalesce(nullif(btrim(profile.display_name), ''), profile.id::text),
    change_type, change_note, linked_calibration
  FROM public.profiles AS profile WHERE profile.id = auth.uid();
$$;

CREATE FUNCTION public.create_work_order(
  target_unit uuid, target_instrument uuid, order_title text, order_description text,
  order_priority text, order_due_on date
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  instrument_tag text;
  requester_name text;
  order_id uuid;
BEGIN
  IF NOT workspace_private.can_use_instrument_unit(target_unit, true) THEN
    RAISE EXCEPTION 'work_order_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.workspace_units WHERE id = target_unit FOR NO KEY UPDATE;
  IF NOT workspace_private.can_use_instrument_unit(target_unit, true) THEN
    RAISE EXCEPTION 'work_order_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT instrument.tag INTO instrument_tag FROM public.instruments AS instrument
    WHERE instrument.id = target_instrument AND instrument.workspace_unit_id = target_unit FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'work_order_invalid_instrument' USING ERRCODE = '22023'; END IF;
  SELECT coalesce(nullif(btrim(display_name), ''), id::text) INTO STRICT requester_name FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.work_orders (workspace_unit_id, instrument_id, instrument_tag, requester_id, requester_name,
    title, description, priority, due_on)
  VALUES (target_unit, target_instrument, instrument_tag, auth.uid(), requester_name,
    btrim(order_title), btrim(order_description), order_priority, order_due_on)
  RETURNING id INTO order_id;
  PERFORM workspace_private.log_work_order_change(order_id, 'create', '');
  RETURN order_id;
END;
$$;

CREATE FUNCTION workspace_private.lock_work_order(target_order uuid)
RETURNS public.work_orders LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  item public.work_orders;
BEGIN
  SELECT * INTO item FROM public.work_orders WHERE id = target_order;
  IF NOT FOUND OR NOT workspace_private.can_use_instrument_unit(item.workspace_unit_id, true) THEN
    RAISE EXCEPTION 'work_order_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.workspace_units WHERE id = item.workspace_unit_id FOR NO KEY UPDATE;
  IF NOT workspace_private.can_use_instrument_unit(item.workspace_unit_id, true) THEN
    RAISE EXCEPTION 'work_order_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO STRICT item FROM public.work_orders WHERE id = target_order FOR UPDATE;
  RETURN item;
END;
$$;

CREATE FUNCTION public.transition_work_order(
  target_order uuid, expected_version integer, transition text, transition_note text,
  target_executor uuid DEFAULT NULL, target_calibration uuid DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item public.work_orders := workspace_private.lock_work_order(target_order);
  is_manager boolean := workspace_private.manages_unit(item.workspace_unit_id, false);
  is_executor boolean := item.executor_id IS NOT DISTINCT FROM auth.uid();
  change_note text := btrim(coalesce(transition_note, ''));
  previous_calibration uuid := item.calibration_id;
BEGIN
  IF item.version IS DISTINCT FROM expected_version OR item.state IN ('completed', 'canceled') THEN
    RAISE EXCEPTION 'work_order_changed' USING ERRCODE = '23514';
  END IF;
  IF char_length(change_note) > 2000 OR (transition IN ('submit', 'approve', 'return', 'cancel') AND change_note !~ '[^[:space:]]') THEN
    RAISE EXCEPTION 'work_order_note_required' USING ERRCODE = '22023';
  END IF;

  CASE transition
    WHEN 'assign' THEN
      IF NOT is_manager OR item.state NOT IN ('open', 'in_progress') THEN
        RAISE EXCEPTION 'work_order_transition_forbidden' USING ERRCODE = '42501';
      END IF;
      SELECT candidate.label INTO item.executor_name FROM workspace_private.work_order_executors(item.workspace_unit_id) AS candidate
        WHERE candidate.account_id = target_executor;
      IF NOT FOUND THEN RAISE EXCEPTION 'work_order_invalid_executor' USING ERRCODE = '22023'; END IF;
      item.executor_id := target_executor;
      item.state := 'open';
      change_note := item.executor_name;
    WHEN 'start' THEN
      IF NOT is_executor OR item.state <> 'open' THEN
        RAISE EXCEPTION 'work_order_transition_forbidden' USING ERRCODE = '42501';
      END IF;
      item.state := 'in_progress';
    WHEN 'submit' THEN
      IF NOT is_executor OR item.state <> 'in_progress' THEN
        RAISE EXCEPTION 'work_order_transition_forbidden' USING ERRCODE = '42501';
      END IF;
      PERFORM FROM public.calibrations
        WHERE id = target_calibration AND workspace_unit_id = item.workspace_unit_id
          AND instrument_id = item.instrument_id AND review_state = 'released' AND user_id = auth.uid();
      IF NOT FOUND THEN RAISE EXCEPTION 'work_order_invalid_calibration' USING ERRCODE = '22023'; END IF;
      item.calibration_id := target_calibration;
      item.state := 'awaiting_approval';
    WHEN 'approve', 'return' THEN
      IF NOT is_manager OR is_executor OR item.state <> 'awaiting_approval' THEN
        RAISE EXCEPTION 'work_order_transition_forbidden' USING ERRCODE = '42501';
      END IF;
      item.state := CASE WHEN transition = 'approve' THEN 'completed' ELSE 'in_progress' END;
      IF transition = 'return' THEN item.calibration_id := NULL; END IF;
    WHEN 'cancel' THEN
      IF NOT is_manager AND NOT (item.requester_id = auth.uid() AND item.state = 'open') THEN
        RAISE EXCEPTION 'work_order_transition_forbidden' USING ERRCODE = '42501';
      END IF;
      item.state := 'canceled';
    ELSE
      RAISE EXCEPTION 'work_order_transition_forbidden' USING ERRCODE = '42501';
  END CASE;

  UPDATE public.work_orders SET executor_id = item.executor_id, executor_name = item.executor_name,
    calibration_id = item.calibration_id, state = item.state, version = item.version + 1 WHERE id = item.id;
  PERFORM workspace_private.log_work_order_change(item.id, transition, change_note, coalesce(item.calibration_id, previous_calibration));
END;
$$;

CREATE FUNCTION public.attach_work_order_file(target_order uuid, upload_name text, upload_type text, encoded_file text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item public.work_orders := workspace_private.lock_work_order(target_order);
  file_bytes bytea;
  attachment_id uuid;
BEGIN
  IF item.state NOT IN ('open', 'in_progress') OR (NOT workspace_private.manages_unit(item.workspace_unit_id, false)
    AND auth.uid() IS DISTINCT FROM item.requester_id AND auth.uid() IS DISTINCT FROM item.executor_id) THEN
    RAISE EXCEPTION 'work_order_forbidden' USING ERRCODE = '42501';
  END IF;
  IF encoded_file IS NULL OR char_length(encoded_file) > 2796204 OR upload_type IS NULL THEN
    RAISE EXCEPTION 'work_order_invalid_file' USING ERRCODE = '22023';
  END IF;
  file_bytes := decode(encoded_file, 'base64');
  IF octet_length(file_bytes) > 2097152 OR NOT (CASE upload_type
    WHEN 'application/pdf' THEN substring(file_bytes FOR 5) = decode('255044462d', 'hex')
    WHEN 'image/png' THEN substring(file_bytes FOR 8) = decode('89504e470d0a1a0a', 'hex')
    WHEN 'image/jpeg' THEN substring(file_bytes FOR 3) = decode('ffd8ff', 'hex')
    ELSE false END) THEN
    RAISE EXCEPTION 'work_order_invalid_file' USING ERRCODE = '22023';
  END IF;
  IF (SELECT count(*) FROM public.work_order_attachments WHERE work_order_id = item.id) >= 10 THEN
    RAISE EXCEPTION 'work_order_attachment_limit' USING ERRCODE = '23514';
  END IF;
  INSERT INTO public.work_order_attachments (work_order_id, uploaded_by, file_name, mime_type, content)
  VALUES (item.id, auth.uid(), btrim(upload_name), upload_type, file_bytes) RETURNING id INTO attachment_id;
  PERFORM workspace_private.log_work_order_change(item.id, 'attach', btrim(upload_name));
  RETURN attachment_id;
END;
$$;

CREATE FUNCTION public.download_work_order_file(target_order uuid, target_file uuid)
RETURNS TABLE (file_name text, mime_type text, content bytea)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT attachment.file_name, attachment.mime_type, attachment.content
  FROM public.work_order_attachments AS attachment
  JOIN public.work_orders AS item ON item.id = attachment.work_order_id
  WHERE item.id = target_order AND attachment.id = target_file
    AND workspace_private.can_use_instrument_unit(item.workspace_unit_id, false);
$$;

REVOKE ALL ON FUNCTION workspace_private.work_order_executors(uuid), workspace_private.lock_work_order(uuid),
  workspace_private.log_work_order_change(uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_work_order_executors(uuid), public.create_work_order(uuid, uuid, text, text, text, date),
  public.transition_work_order(uuid, integer, text, text, uuid, uuid), public.attach_work_order_file(uuid, text, text, text),
  public.download_work_order_file(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_work_order_executors(uuid), public.create_work_order(uuid, uuid, text, text, text, date),
  public.transition_work_order(uuid, integer, text, text, uuid, uuid), public.attach_work_order_file(uuid, text, text, text),
  public.download_work_order_file(uuid, uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
