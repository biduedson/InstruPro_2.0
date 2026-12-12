ALTER TABLE public.instruments
  ADD COLUMN kks TEXT CHECK (kks IS NULL OR (char_length(kks) <= 120 AND kks !~ '^[[:space:]]*$')),
  ADD COLUMN plant TEXT CHECK (plant IS NULL OR (char_length(plant) <= 120 AND plant !~ '^[[:space:]]*$'));

CREATE TABLE public.instrument_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  instrument_id UUID REFERENCES public.instruments(id) ON DELETE SET NULL,
  owner_id UUID NOT NULL,
  actor_id UUID,
  actor_name TEXT,
  instrument_tag TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('created', 'moved', 'replaced', 'range_changed', 'state_changed', 'maintenance', 'updated', 'deleted')),
  changes JSONB NOT NULL DEFAULT '[]'::jsonb,
  note TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX instrument_events_owner_instrument_date
  ON public.instrument_events (owner_id, instrument_id, occurred_at DESC);

ALTER TABLE public.instrument_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY instrument_events_own ON public.instrument_events
  FOR SELECT TO authenticated USING (owner_id = auth.uid());

REVOKE ALL ON public.instrument_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.instrument_events TO authenticated;

CREATE FUNCTION public.track_instrument_events()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor UUID := auth.uid();
  actor_label TEXT;
  event_group RECORD;
BEGIN
  SELECT NULLIF(btrim(display_name), '') INTO actor_label
    FROM public.profiles WHERE id = actor;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.instrument_events (instrument_id, owner_id, actor_id, actor_name, instrument_tag, kind)
      VALUES (NEW.id, NEW.user_id, actor, actor_label, NEW.tag, 'created');
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.instrument_events (owner_id, actor_id, actor_name, instrument_tag, kind)
      VALUES (OLD.user_id, actor, actor_label, OLD.tag, 'deleted');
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
    INSERT INTO public.instrument_events (instrument_id, owner_id, actor_id, actor_name, instrument_tag, kind, changes)
      VALUES (NEW.id, NEW.user_id, actor, actor_label, NEW.tag, event_group.kind, event_group.changes);
  END LOOP;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.track_instrument_events() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER instrument_history
  AFTER INSERT OR DELETE OR UPDATE OF kks, plant, area, location, manufacturer, model,
    serial_number, variable, range_min, range_max, unit, resolution, operational_status,
    tag, description, responsible, criticality, tolerance, frequency_months, output_signal, technician
  ON public.instruments FOR EACH ROW EXECUTE FUNCTION public.track_instrument_events();

CREATE FUNCTION public.record_instrument_maintenance(target_instrument UUID, maintenance_note TEXT)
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
    WHERE id = target_instrument AND user_id = actor FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Instrument not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT NULLIF(btrim(display_name), '') INTO actor_label
    FROM public.profiles WHERE id = actor;

  INSERT INTO public.instrument_events (instrument_id, owner_id, actor_id, actor_name, instrument_tag, kind, note)
    VALUES (target.id, target.user_id, actor, actor_label, target.tag, 'maintenance', details);
END;
$$;

REVOKE ALL ON FUNCTION public.record_instrument_maintenance(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_instrument_maintenance(UUID, TEXT) TO authenticated;
