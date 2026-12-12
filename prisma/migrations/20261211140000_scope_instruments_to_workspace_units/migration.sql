BEGIN;

ALTER TABLE public.instruments ADD COLUMN workspace_unit_id uuid REFERENCES public.workspace_units(id);
ALTER TABLE public.instrument_events ADD COLUMN workspace_unit_id uuid REFERENCES public.workspace_units(id);

ALTER TABLE public.instruments DROP CONSTRAINT instruments_user_id_tag_key;
CREATE UNIQUE INDEX instruments_personal_tag_key ON public.instruments (user_id, tag) WHERE workspace_unit_id IS NULL;
CREATE UNIQUE INDEX instruments_workspace_unit_tag_key ON public.instruments (workspace_unit_id, tag) WHERE workspace_unit_id IS NOT NULL;
CREATE INDEX instrument_events_unit_instrument_date
  ON public.instrument_events (workspace_unit_id, instrument_id, occurred_at DESC)
  WHERE workspace_unit_id IS NOT NULL;

CREATE FUNCTION workspace_private.can_use_instrument_unit(target_unit uuid, write_required boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT target_unit IS NOT NULL AND (
    workspace_private.manages_unit(target_unit, true) OR EXISTS (
      SELECT FROM public.workspace_unit_members
      WHERE unit_id = target_unit AND account_id = auth.uid() AND accepted_at IS NOT NULL
        AND (NOT write_required OR role IN ('admin', 'technician'))
    )
  );
$$;

REVOKE ALL ON FUNCTION workspace_private.can_use_instrument_unit(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION workspace_private.can_use_instrument_unit(uuid, boolean) TO authenticated;

CREATE FUNCTION public.can_operate_instrument_scope(target_unit uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE WHEN target_unit IS NULL THEN public.can_operate_workspace()
    ELSE workspace_private.can_use_instrument_unit(target_unit, true) END;
$$;

REVOKE ALL ON FUNCTION public.can_operate_instrument_scope(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_operate_instrument_scope(uuid) TO authenticated;

DROP POLICY instruments_own ON public.instruments;
CREATE POLICY instruments_read_scope ON public.instruments FOR SELECT TO authenticated USING (
  (workspace_unit_id IS NULL AND user_id = (SELECT auth.uid()))
  OR workspace_private.can_use_instrument_unit(workspace_unit_id, false)
);
CREATE POLICY instruments_create_scope ON public.instruments FOR INSERT TO authenticated WITH CHECK (
  user_id = (SELECT auth.uid()) AND public.can_operate_instrument_scope(workspace_unit_id)
);
CREATE POLICY instruments_edit_scope ON public.instruments FOR UPDATE TO authenticated
  USING (
    ((workspace_unit_id IS NULL AND user_id = (SELECT auth.uid())) OR workspace_unit_id IS NOT NULL)
    AND public.can_operate_instrument_scope(workspace_unit_id)
  )
  WITH CHECK (
    ((workspace_unit_id IS NULL AND user_id = (SELECT auth.uid())) OR workspace_unit_id IS NOT NULL)
    AND public.can_operate_instrument_scope(workspace_unit_id)
  );
CREATE POLICY instruments_remove_scope ON public.instruments FOR DELETE TO authenticated USING (
  ((workspace_unit_id IS NULL AND user_id = (SELECT auth.uid())) OR workspace_unit_id IS NOT NULL)
  AND public.can_operate_instrument_scope(workspace_unit_id)
);

DROP TRIGGER enforce_workspace_write_role ON public.instruments;
DROP TRIGGER enforce_workspace_write_role ON public.instrument_events;

CREATE FUNCTION workspace_private.enforce_instrument_write_scope()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  intended_unit uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND (
    OLD.workspace_unit_id IS DISTINCT FROM NEW.workspace_unit_id OR OLD.user_id IS DISTINCT FROM NEW.user_id
  ) THEN
    RAISE EXCEPTION 'instrument_scope_immutable' USING ERRCODE = '42501';
  END IF;
  intended_unit := CASE WHEN TG_OP = 'DELETE' THEN OLD.workspace_unit_id ELSE NEW.workspace_unit_id END;
  IF auth.uid() IS NOT NULL AND NOT public.can_operate_instrument_scope(intended_unit) THEN
    RAISE EXCEPTION 'workspace_write_forbidden' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION workspace_private.enforce_instrument_write_scope() FROM PUBLIC;
CREATE TRIGGER enforce_instrument_write_scope
  BEFORE INSERT OR UPDATE OR DELETE ON public.instruments
  FOR EACH ROW EXECUTE FUNCTION workspace_private.enforce_instrument_write_scope();

DROP POLICY instrument_events_own ON public.instrument_events;
CREATE POLICY instrument_events_read_scope ON public.instrument_events FOR SELECT TO authenticated USING (
  (workspace_unit_id IS NULL AND owner_id = (SELECT auth.uid()))
  OR workspace_private.can_use_instrument_unit(workspace_unit_id, false)
);

CREATE FUNCTION workspace_private.check_personal_instrument_scope()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (auth.uid() IS NULL OR NEW.user_id = auth.uid()) AND EXISTS (
    SELECT FROM public.instruments
    WHERE id = NEW.instrument_id AND user_id = NEW.user_id AND workspace_unit_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'instrument_requires_unit_calibration' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION workspace_private.check_personal_instrument_scope() FROM PUBLIC;
CREATE TRIGGER check_personal_instrument_scope
  BEFORE INSERT OR UPDATE OF instrument_id ON public.calibrations
  FOR EACH ROW EXECUTE FUNCTION workspace_private.check_personal_instrument_scope();
CREATE TRIGGER check_personal_instrument_scope
  BEFORE INSERT OR UPDATE OF instrument_id ON public.calibration_execution_drafts
  FOR EACH ROW EXECUTE FUNCTION workspace_private.check_personal_instrument_scope();

CREATE OR REPLACE FUNCTION public.track_instrument_events()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor UUID := auth.uid();
  actor_label TEXT;
  event_group RECORD;
BEGIN
  SELECT NULLIF(btrim(display_name), '') INTO actor_label
    FROM public.profiles WHERE id = actor;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.instrument_events (instrument_id, owner_id, actor_id, actor_name, workspace_unit_id, instrument_tag, kind)
      VALUES (NEW.id, NEW.user_id, actor, actor_label, NEW.workspace_unit_id, NEW.tag, 'created');
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.instrument_events (owner_id, actor_id, actor_name, workspace_unit_id, instrument_tag, kind)
      VALUES (OLD.user_id, actor, actor_label, OLD.workspace_unit_id, OLD.tag, 'deleted');
    RETURN OLD;
  END IF;

  FOR event_group IN
    SELECT fields.kind, jsonb_agg(jsonb_build_object(
      'field', fields.name,
      'before', to_jsonb(OLD) -> fields.name,
      'after', to_jsonb(NEW) -> fields.name
    ) ORDER BY fields.position) AS changes
    FROM (VALUES
      (1, 'moved', 'plant'), (2, 'moved', 'area'), (3, 'moved', 'location'),
      (4, 'replaced', 'manufacturer'), (5, 'replaced', 'model'), (6, 'replaced', 'serial_number'),
      (7, 'range_changed', 'variable'), (8, 'range_changed', 'range_min'), (9, 'range_changed', 'range_max'),
      (10, 'range_changed', 'unit'), (11, 'range_changed', 'resolution'),
      (12, 'state_changed', 'operational_status'),
      (13, 'updated', 'tag'), (14, 'updated', 'kks'), (15, 'updated', 'description'),
      (16, 'updated', 'responsible'), (17, 'updated', 'criticality'),
      (18, 'updated', 'tolerance'), (19, 'updated', 'frequency_months'),
      (20, 'updated', 'output_signal'), (21, 'updated', 'technician')
    ) AS fields(position, kind, name)
    WHERE (to_jsonb(OLD) -> fields.name) IS DISTINCT FROM (to_jsonb(NEW) -> fields.name)
    GROUP BY fields.kind
  LOOP
    INSERT INTO public.instrument_events (instrument_id, owner_id, actor_id, actor_name, workspace_unit_id, instrument_tag, kind, changes)
      VALUES (NEW.id, NEW.user_id, actor, actor_label, NEW.workspace_unit_id, NEW.tag, event_group.kind, event_group.changes);
  END LOOP;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_instrument_maintenance(target_instrument UUID, maintenance_note TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor UUID := auth.uid();
  actor_label TEXT;
  target public.instruments;
  details TEXT := btrim(maintenance_note);
BEGIN
  IF actor IS NULL OR details IS NULL OR char_length(details) > 1000 OR details !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'Invalid maintenance details' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO target FROM public.instruments
    WHERE id = target_instrument AND (
      (workspace_unit_id IS NULL AND user_id = actor) OR
      workspace_private.can_use_instrument_unit(workspace_unit_id, true)
    ) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Instrument not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.can_operate_instrument_scope(target.workspace_unit_id) THEN
    RAISE EXCEPTION 'workspace_write_forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT NULLIF(btrim(display_name), '') INTO actor_label
    FROM public.profiles WHERE id = actor;

  INSERT INTO public.instrument_events (instrument_id, owner_id, actor_id, actor_name, workspace_unit_id, instrument_tag, kind, note)
    VALUES (target.id, target.user_id, actor, actor_label, target.workspace_unit_id, target.tag, 'maintenance', details);
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_inventory_import(batch_id uuid, batch_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  signature bytea;
  stored public.inventory_import_batches;
  entry jsonb;
  instrument public.instruments;
  line_number integer;
  row_tag text;
  row_status text;
  inserted_id uuid;
  outcomes jsonb := '[]'::jsonb;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'inventory_import_auth_required'; END IF;
  IF batch_id IS NULL OR jsonb_typeof(batch_rows) IS DISTINCT FROM 'array'
     OR pg_column_size(batch_rows) > 4194304 THEN
    RAISE EXCEPTION 'inventory_import_invalid';
  END IF;
  IF jsonb_array_length(batch_rows) NOT BETWEEN 1 AND 500 OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(batch_rows) AS row(value)
    WHERE jsonb_typeof(value) IS DISTINCT FROM 'object'
       OR jsonb_typeof(value->'line') IS DISTINCT FROM 'number'
       OR value->>'line' !~ '^[1-9][0-9]{0,9}$'
       OR (value->>'line')::numeric NOT BETWEEN 2 AND 2147483647
       OR jsonb_typeof(value->'tag') IS DISTINCT FROM 'string'
       OR coalesce(jsonb_typeof(value->'instrument'), '') NOT IN ('object', 'null')
  ) OR (SELECT count(DISTINCT value->>'line') FROM jsonb_array_elements(batch_rows))
      <> jsonb_array_length(batch_rows) THEN
    RAISE EXCEPTION 'inventory_import_invalid';
  END IF;

  signature := sha256(convert_to(batch_rows::text, 'UTF8'));
  INSERT INTO public.inventory_import_batches (user_id, id, payload_hash)
  VALUES (actor, batch_id, signature)
  ON CONFLICT (user_id, id) DO NOTHING;

  IF NOT FOUND THEN
    SELECT * INTO stored FROM public.inventory_import_batches b WHERE b.user_id = actor AND b.id = batch_id;
    IF stored.payload_hash IS DISTINCT FROM signature THEN
      RAISE EXCEPTION 'inventory_import_batch_conflict';
    END IF;
    RETURN stored.results;
  END IF;

  FOR entry IN SELECT value FROM jsonb_array_elements(batch_rows) LOOP
    line_number := (entry->>'line')::integer;
    row_tag := entry->>'tag';
    inserted_id := NULL;
    row_status := CASE WHEN entry->>'reason' = 'invalid' THEN 'invalid' ELSE 'excluded' END;
    IF jsonb_typeof(entry->'instrument') = 'object' THEN
      BEGIN
        instrument := jsonb_populate_record(NULL::public.instruments, entry->'instrument');
        IF instrument.tag IS DISTINCT FROM row_tag OR nullif(btrim(instrument.tag), '') IS NULL
           OR nullif(btrim(instrument.description), '') IS NULL
           OR nullif(btrim(instrument.area), '') IS NULL OR nullif(btrim(instrument.unit), '') IS NULL
           OR NOT (instrument.range_min > '-Infinity'::double precision AND instrument.range_max < 'Infinity'::double precision
                   AND instrument.tolerance < 'Infinity'::double precision)
           OR (instrument.last_calibration IS NOT NULL AND NOT isfinite(instrument.last_calibration))
           OR (instrument.next_calibration IS NOT NULL AND NOT isfinite(instrument.next_calibration)) THEN
          RAISE check_violation;
        END IF;
        INSERT INTO public.instruments (
          user_id, tag, description, area, variable, unit, range_min, range_max, tolerance, frequency_months,
          manufacturer, model, serial_number, location, output_signal, technician, kks, plant, resolution,
          criticality, responsible, operational_status, last_calibration, next_calibration
        ) VALUES (
          actor, instrument.tag, instrument.description, instrument.area, instrument.variable, instrument.unit,
          instrument.range_min, instrument.range_max, instrument.tolerance, instrument.frequency_months,
          coalesce(instrument.manufacturer, ''), coalesce(instrument.model, ''), coalesce(instrument.serial_number, ''),
          coalesce(instrument.location, ''), coalesce(instrument.output_signal, '4–20 mA'), coalesce(instrument.technician, ''),
          instrument.kks, instrument.plant, instrument.resolution, instrument.criticality, instrument.responsible,
          instrument.operational_status, instrument.last_calibration, instrument.next_calibration
        )
        ON CONFLICT (user_id, tag) WHERE workspace_unit_id IS NULL DO NOTHING RETURNING id INTO inserted_id;
        row_status := CASE WHEN inserted_id IS NULL THEN 'duplicate' ELSE 'imported' END;
      EXCEPTION WHEN check_violation OR not_null_violation OR data_exception THEN
        row_status := 'invalid';
      END;
    END IF;

    outcomes := outcomes || jsonb_build_array(
      jsonb_build_object('line', line_number, 'tag', row_tag, 'status', row_status, 'instrument_id', inserted_id)
    );
  END LOOP;

  UPDATE public.inventory_import_batches b SET results = outcomes
  WHERE b.user_id = actor AND b.id = batch_id;
  RETURN outcomes;
END;
$$;

COMMIT;
