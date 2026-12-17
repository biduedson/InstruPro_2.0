SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS actor \gset
SELECT set_config('stage_one.actor', :'actor', false) AS actor_key \gset

INSERT INTO public.profiles (id, display_name, job_title) VALUES (:'actor', 'Operator', 'Cargo de teste') ON CONFLICT (id, 'Cargo de teste') DO UPDATE SET display_name = EXCLUDED.display_name;

INSERT INTO public.instruments (tag, description, plant, area, variable, range_min, range_max, unit, tolerance, next_calibration)
  VALUES ('HISTORY-01', 'Test instrument', 'Plant A', 'Test', 'Pressão', 0, 100, 'bar', 1, CURRENT_DATE + 60)
  RETURNING id AS instrument_id \gset

UPDATE public.instruments SET plant = 'Plant B', serial_number = 'SECOND', range_max = 120,
  operational_status = 'Bloqueado', kks = 'KKS-01' WHERE id = :'instrument_id';
UPDATE public.instruments SET plant = plant WHERE id = :'instrument_id';
SELECT public.record_instrument_maintenance(:'instrument_id', 'Maintenance test');

DO $$
DECLARE actor UUID := current_setting('stage_one.actor')::uuid;
BEGIN
    IF NOT EXISTS (SELECT FROM public.profiles WHERE id = actor AND role = 'user' AND display_name = 'Operator') THEN
        RAISE EXCEPTION 'Profile save stopped working.';
    END IF;
    IF has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE')
       OR has_column_privilege('authenticated', 'public.profiles', 'role', 'INSERT')
       OR has_table_privilege('authenticated', 'public.instrument_events', 'INSERT')
       OR has_table_privilege('authenticated', 'public.instrument_events', 'UPDATE')
       OR has_table_privilege('authenticated', 'public.instrument_events', 'DELETE') THEN
        RAISE EXCEPTION 'Protected fields or history have unexpected grants.';
    END IF;
    IF (SELECT count(*) FROM public.instrument_events WHERE instrument_tag = 'HISTORY-01') <> 7 THEN
        RAISE EXCEPTION 'Unexpected number of instrument events.';
    END IF;
    IF EXISTS (SELECT FROM public.instrument_events WHERE instrument_tag = 'HISTORY-01' AND actor_id IS DISTINCT FROM actor) THEN
        RAISE EXCEPTION 'Actor attribution differs.';
    END IF;
    IF NOT EXISTS (
        SELECT FROM public.instrument_events WHERE instrument_tag = 'HISTORY-01' AND kind = 'moved'
        AND changes @> '[{"field":"plant","before":"Plant A","after":"Plant B"}]'
    ) OR NOT EXISTS (
        SELECT FROM public.instrument_events WHERE instrument_tag = 'HISTORY-01' AND kind = 'maintenance' AND note = 'Maintenance test'
    ) THEN
        RAISE EXCEPTION 'Change or maintenance details are missing.';
    END IF;
    IF NOT EXISTS (
        SELECT FROM public.instruments WHERE tag = 'HISTORY-01' AND operational_status = 'Bloqueado'
          AND next_calibration = CURRENT_DATE + 60
    ) THEN
        RAISE EXCEPTION 'Operational status affected the next due date.';
    END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS other_user \gset
DO $$ BEGIN
    IF EXISTS (SELECT FROM public.instrument_events WHERE instrument_tag = 'HISTORY-01') THEN
        RAISE EXCEPTION 'Instrument events are visible outside their owner.';
    END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', :'actor', false) AS restore_actor \gset
DELETE FROM public.instruments WHERE id = :'instrument_id';
DO $$ BEGIN
    IF (SELECT count(*) FROM public.instrument_events WHERE instrument_tag = 'HISTORY-01' AND instrument_id IS NULL) <> 8 THEN
        RAISE EXCEPTION 'Historical events did not survive deleting the instrument.';
    END IF;
END $$;
