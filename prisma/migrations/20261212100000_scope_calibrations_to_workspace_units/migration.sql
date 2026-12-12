BEGIN;

ALTER TABLE public.calibrations
  ADD COLUMN workspace_unit_id uuid REFERENCES public.workspace_units(id),
  DROP CONSTRAINT calibrations_instrument_id_user_id_fkey,
  ADD CONSTRAINT calibrations_instrument_id_fkey FOREIGN KEY (instrument_id)
    REFERENCES public.instruments(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE public.calibration_execution_drafts
  ADD COLUMN workspace_unit_id uuid REFERENCES public.workspace_units(id),
  DROP CONSTRAINT execution_drafts_instrument_owner_fkey,
  ADD CONSTRAINT execution_drafts_instrument_fkey FOREIGN KEY (instrument_id)
    REFERENCES public.instruments(id) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX calibrations_unit_execution_date ON public.calibrations (workspace_unit_id, execution_date DESC);
CREATE INDEX calibrations_instrument_date ON public.calibrations (instrument_id, execution_date DESC);
CREATE INDEX execution_drafts_unit_owner_updated
  ON public.calibration_execution_drafts (workspace_unit_id, user_id, updated_at DESC);

DROP POLICY calibrations_read ON public.calibrations;
CREATE POLICY calibrations_read_scope ON public.calibrations FOR SELECT TO authenticated USING (
  (workspace_unit_id IS NULL AND user_id = (SELECT auth.uid()))
  OR workspace_private.can_use_instrument_unit(workspace_unit_id, false)
);
ALTER POLICY calibrations_insert ON public.calibrations WITH CHECK (
  workspace_unit_id IS NULL AND user_id = (SELECT auth.uid())
);

ALTER POLICY execution_drafts_read_own ON public.calibration_execution_drafts USING (
  user_id = (SELECT auth.uid()) AND (
    workspace_unit_id IS NULL OR workspace_private.can_use_instrument_unit(workspace_unit_id, true)
  )
);

DROP TRIGGER enforce_workspace_write_role ON public.calibrations;
DROP TRIGGER enforce_workspace_write_role ON public.calibration_execution_drafts;
DROP TRIGGER check_personal_instrument_scope ON public.calibrations;
DROP TRIGGER check_personal_instrument_scope ON public.calibration_execution_drafts;
DROP FUNCTION workspace_private.check_personal_instrument_scope();

CREATE FUNCTION workspace_private.bind_calibration_instrument_scope()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  instrument_owner uuid;
  target_unit uuid;
  evidence jsonb;
BEGIN
  IF actor IS NOT NULL AND actor <> NEW.user_id THEN
    RAISE EXCEPTION 'execution_draft_instrument_unavailable' USING ERRCODE = '42501';
  END IF;

  SELECT user_id, workspace_unit_id INTO instrument_owner, target_unit
    FROM public.instruments WHERE id = NEW.instrument_id FOR UPDATE;
  IF NOT FOUND OR (target_unit IS NULL AND instrument_owner <> NEW.user_id)
    OR (actor IS NOT NULL AND NOT public.can_operate_instrument_scope(target_unit)) THEN
    RAISE EXCEPTION 'execution_draft_instrument_unavailable' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' AND (
    OLD.workspace_unit_id IS DISTINCT FROM target_unit OR OLD.user_id IS DISTINCT FROM NEW.user_id
  ) THEN
    RAISE EXCEPTION 'execution_draft_unavailable' USING ERRCODE = '42501';
  END IF;

  IF target_unit IS NOT NULL THEN
    evidence := CASE WHEN TG_TABLE_NAME = 'calibrations' THEN to_jsonb(NEW) ELSE to_jsonb(NEW)->'payload' END;
    IF evidence->>'reference_certificate_id' IS NOT NULL OR evidence->>'reference_exception_reason' IS NOT NULL
      OR evidence->>'procedure_revision_id' IS NOT NULL THEN
      RAISE EXCEPTION 'unit_calibration_requires_manual_documents' USING ERRCODE = '22023';
    END IF;
    IF jsonb_path_exists(evidence, '$.points[*].indication_origin') THEN
      RAISE EXCEPTION 'unit_calibration_requires_manual_readings' USING ERRCODE = '22023';
    END IF;
  END IF;

  NEW.workspace_unit_id := target_unit;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION workspace_private.bind_calibration_instrument_scope() FROM PUBLIC, anon, authenticated;

-- Run before reference and decision triggers.
CREATE TRIGGER apply_calibration_instrument_scope_before
  BEFORE INSERT ON public.calibrations FOR EACH ROW
  EXECUTE FUNCTION workspace_private.bind_calibration_instrument_scope();
CREATE TRIGGER apply_calibration_instrument_scope_before
  BEFORE INSERT OR UPDATE OF instrument_id, workspace_unit_id, user_id ON public.calibration_execution_drafts FOR EACH ROW
  EXECUTE FUNCTION workspace_private.bind_calibration_instrument_scope();

CREATE FUNCTION workspace_private.require_personal_reading_artifact()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  draft_key uuid;
BEGIN
  draft_key := coalesce(to_jsonb(NEW)->>'draft_id', to_jsonb(NEW)->>'execution_id')::uuid;
  IF EXISTS (
    SELECT FROM public.calibration_execution_drafts
    WHERE id = draft_key AND user_id = NEW.user_id AND workspace_unit_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'unit_calibration_requires_manual_readings' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION workspace_private.require_personal_reading_artifact() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER require_personal_reading_artifact
  BEFORE INSERT ON public.measurement_import_batches FOR EACH ROW
  EXECUTE FUNCTION workspace_private.require_personal_reading_artifact();
CREATE TRIGGER require_personal_reading_artifact
  BEFORE INSERT ON public.device_reading_reviews FOR EACH ROW
  EXECUTE FUNCTION workspace_private.require_personal_reading_artifact();

CREATE OR REPLACE FUNCTION public.save_calibration_execution_draft(target_draft uuid, expected_version integer, draft_payload jsonb)
RETURNS public.calibration_execution_drafts
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  target_instrument uuid := (draft_payload->>'instrument_id')::uuid;
  stored public.calibration_execution_drafts;
  target_unit uuid;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'execution_draft_auth_required'; END IF;
  IF target_draft IS NULL OR jsonb_typeof(draft_payload) IS DISTINCT FROM 'object'
    OR jsonb_typeof(draft_payload->'points') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'execution_draft_invalid';
  END IF;
  IF jsonb_array_length(draft_payload->'points') NOT BETWEEN 1 AND 100 OR pg_column_size(draft_payload) > 131072 THEN
    RAISE EXCEPTION 'execution_draft_invalid';
  END IF;
  SELECT workspace_unit_id INTO target_unit FROM public.instruments
    WHERE id = target_instrument AND (
      (workspace_unit_id IS NULL AND user_id = actor) OR
      workspace_private.can_use_instrument_unit(workspace_unit_id, true)
    ) FOR UPDATE;
  IF NOT FOUND OR NOT public.can_operate_instrument_scope(target_unit) THEN
    RAISE EXCEPTION 'execution_draft_instrument_unavailable';
  END IF;

  IF draft_payload->>'workspace_unit_id' IS DISTINCT FROM target_unit::text THEN
    RAISE EXCEPTION 'execution_draft_scope_changed';
  END IF;
  draft_payload := draft_payload - 'workspace_unit_id';

  IF expected_version IS NULL THEN
    INSERT INTO public.calibration_execution_drafts (id, user_id, instrument_id, payload)
    VALUES (target_draft, actor, target_instrument, draft_payload)
    ON CONFLICT (id) DO NOTHING
    RETURNING * INTO stored;
    IF FOUND THEN RETURN stored; END IF;
  END IF;

  SELECT * INTO stored
  FROM public.calibration_execution_drafts
  WHERE id = target_draft AND user_id = actor
  FOR UPDATE;
  IF NOT FOUND OR stored.workspace_unit_id IS DISTINCT FROM target_unit THEN
    RAISE EXCEPTION 'execution_draft_unavailable';
  END IF;

  -- A retransmitted write returns the result it already committed.
  IF stored.payload = draft_payload AND (
    stored.version = expected_version OR stored.version - 1 = coalesce(expected_version, 0)
  ) THEN
    RETURN stored;
  END IF;
  IF stored.calibration_id IS NOT NULL THEN RAISE EXCEPTION 'execution_draft_completed'; END IF;
  IF stored.version IS DISTINCT FROM expected_version THEN RAISE EXCEPTION 'execution_draft_conflict'; END IF;

  UPDATE public.calibration_execution_drafts
  SET payload = draft_payload, instrument_id = target_instrument,
      version = version + 1, updated_at = clock_timestamp()
  WHERE id = stored.id
  RETURNING * INTO stored;
  RETURN stored;
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_calibration_execution(target_draft uuid, expected_version integer, draft_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  stored public.calibration_execution_drafts;
  input public.calibrations;
  calibration_key uuid;
BEGIN
  stored := public.save_calibration_execution_draft(target_draft, expected_version, draft_payload);
  IF stored.calibration_id IS NOT NULL THEN RETURN stored.calibration_id; END IF;

  input := jsonb_populate_record(NULL::public.calibrations, stored.payload);
  IF input.execution_date IS NULL OR nullif(btrim(input.company), '') IS NULL
    OR nullif(btrim(input.client), '') IS NULL OR nullif(btrim(input.technician), '') IS NULL
    OR (input.reference_certificate_id IS NULL AND
      (nullif(btrim(input.standard), '') IS NULL OR nullif(btrim(input.traceability), '') IS NULL))
    OR (input.procedure_revision_id IS NULL AND nullif(btrim(input.procedure), '') IS NULL)
    OR EXISTS (
      SELECT FROM jsonb_array_elements(input.points) AS readings(point)
      WHERE jsonb_typeof(point->'reference') IS DISTINCT FROM 'number'
        OR jsonb_typeof(point->'indicated') IS DISTINCT FROM 'number'
        OR jsonb_typeof(point->'uncertainty') IS DISTINCT FROM 'number'
        OR coalesce(point->>'phase', '') NOT IN ('As Found', 'As Left')
        OR coalesce(point->>'cycle', '') NOT IN ('Ascendente', 'Descendente')
        OR coalesce(jsonb_typeof(point->'signal'), '') NOT IN ('number', 'null')
        OR CASE WHEN point ? 'indication_origin' THEN
          jsonb_typeof(point->'indication_origin') IS DISTINCT FROM 'object'
          OR jsonb_typeof(point->'indication_origin'->'source') IS DISTINCT FROM 'string'
          OR char_length(btrim(point->'indication_origin'->>'source')) NOT BETWEEN 1 AND 160
          OR jsonb_typeof(point->'indication_origin'->'captured_at') IS DISTINCT FROM 'string'
          OR NOT isfinite((point->'indication_origin'->>'captured_at')::timestamptz)
        ELSE false END
    ) THEN
    RAISE EXCEPTION 'execution_draft_incomplete';
  END IF;

  INSERT INTO public.calibrations (
    user_id, instrument_id, certificate_number, execution_date, technician, company, client,
    reference_certificate_id, reference_exception_reason, standard, traceability,
    procedure_revision_id, procedure, ambient_temperature, humidity, observations, points
  ) VALUES (
    stored.user_id, stored.instrument_id,
    format('IP-%s-%s', to_char(input.execution_date, 'YYYY'), upper(left(gen_random_uuid()::text, 8))),
    input.execution_date, input.technician, input.company, input.client,
    input.reference_certificate_id, input.reference_exception_reason, coalesce(input.standard, ''), coalesce(input.traceability, ''),
    input.procedure_revision_id, coalesce(input.procedure, ''), coalesce(input.ambient_temperature, ''),
    coalesce(input.humidity, ''), coalesce(input.observations, ''), input.points
  ) RETURNING id INTO calibration_key;

  UPDATE public.calibration_execution_drafts SET calibration_id = calibration_key, updated_at = clock_timestamp()
  WHERE id = stored.id;
  RETURN calibration_key;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_calibration()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  inst public.instruments;
  revision public.calibration_procedure_revisions;
  procedure_code text;
  plan jsonb;
  point_count integer;
  point_number integer;
  repetition_count integer;
  expected_reference double precision;
  reference_value double precision;
  canonical_points jsonb := '[]'::jsonb;
  p jsonb;
  err double precision;
  uncertainty double precision;
  span double precision;
  phase text;
  worst double precision := 0;
  seen integer;
BEGIN
  SELECT * INTO inst
  FROM public.instruments
  WHERE id = NEW.instrument_id
    AND workspace_unit_id IS NOT DISTINCT FROM NEW.workspace_unit_id
    AND (NEW.workspace_unit_id IS NOT NULL OR user_id = NEW.user_id)
  FOR UPDATE;

  IF NOT FOUND
    OR NEW.execution_date > (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date
    OR length(trim(NEW.technician)) = 0
    OR length(trim(NEW.standard)) = 0
    OR (NEW.procedure_revision_id IS NULL AND length(trim(NEW.procedure)) = 0) THEN
    RAISE EXCEPTION 'Dados de calibração inválidos';
  END IF;

  NEW.snapshot = to_jsonb(inst);
  span = inst.range_max - inst.range_min;

  IF NEW.procedure_revision_id IS NULL THEN
    NEW.procedure_snapshot = NULL;
    IF jsonb_typeof(NEW.points) <> 'array' OR jsonb_array_length(NEW.points) < 10 THEN
      RAISE EXCEPTION 'Informe ao menos cinco pontos ascendentes e descendentes';
    END IF;
  ELSE
    SELECT r.* INTO revision
    FROM public.calibration_procedure_revisions r
    WHERE r.id = NEW.procedure_revision_id AND r.user_id = NEW.user_id
      AND r.published_at IS NOT NULL AND r.measurement_plan IS NOT NULL;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'procedure_revision_unavailable';
    END IF;
    IF revision.quantity IS DISTINCT FROM inst.variable
      OR BTRIM(revision.unit) IS DISTINCT FROM BTRIM(inst.unit)
      OR revision.range_min IS NULL OR revision.range_min > inst.range_min
      OR revision.range_max IS NULL OR revision.range_max < inst.range_max THEN
      RAISE EXCEPTION 'procedure_revision_incompatible';
    END IF;

    SELECT code INTO STRICT procedure_code
    FROM public.calibration_procedures
    WHERE id = revision.procedure_id AND user_id = revision.user_id;

    plan = revision.measurement_plan;
    point_count = jsonb_array_length(plan->'points');
    repetition_count = (plan->>'repetitions')::integer;
    IF jsonb_typeof(NEW.points) IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'procedure_measurement_grid_mismatch';
    END IF;
    IF jsonb_array_length(NEW.points) <> point_count * repetition_count
      * jsonb_array_length(plan->'phases') * jsonb_array_length(plan->'cycles') THEN
      RAISE EXCEPTION 'procedure_measurement_grid_mismatch';
    END IF;

    NEW.procedure = format('%s · rev. %s · %s', procedure_code, revision.revision, revision.title);
    NEW.procedure_snapshot = jsonb_build_object(
      'code', procedure_code, 'revision', revision.revision, 'title', revision.title,
      'published_at', revision.published_at, 'quantity', revision.quantity, 'unit', revision.unit,
      'range_min', revision.range_min, 'range_max', revision.range_max, 'method', revision.method,
      'acceptance_criteria', revision.acceptance_criteria, 'responsible', revision.responsible,
      'measurement_plan', plan, 'uncertainty_budget', revision.uncertainty_budget
    );
  END IF;

  phase = CASE
    WHEN EXISTS (
      SELECT 1
      FROM jsonb_array_elements(NEW.points) x
      WHERE x->>'phase' = 'As Left'
    ) THEN 'As Left'
    ELSE 'As Found'
  END;

  FOR p IN SELECT * FROM jsonb_array_elements(NEW.points) LOOP
    IF p->>'phase' NOT IN ('As Found', 'As Left')
      OR p->>'cycle' NOT IN ('Ascendente', 'Descendente')
      OR p->>'indicated' IS NULL
      OR p->>'reference' IS NULL
      OR p->>'uncertainty' IS NULL
      OR (p->>'uncertainty')::float < 0
      OR (p->>'reference')::float < inst.range_min
      OR (p->>'reference')::float > inst.range_max THEN
      RAISE EXCEPTION 'Medição inválida';
    END IF;

    reference_value = (p->>'reference')::float;
    IF plan IS NOT NULL THEN
      IF NOT COALESCE((plan->'phases') ? (p->>'phase'), false)
        OR NOT COALESCE((plan->'cycles') ? (p->>'cycle'), false)
        OR jsonb_typeof(p->'point_index') IS DISTINCT FROM 'number'
        OR COALESCE(p->>'point_index', '') !~ '^[1-9][0-9]{0,2}$'
        OR jsonb_typeof(p->'repetition') IS DISTINCT FROM 'number'
        OR COALESCE(p->>'repetition', '') !~ '^[1-9][0-9]{0,2}$' THEN
        RAISE EXCEPTION 'procedure_measurement_grid_mismatch';
      END IF;
      point_number = (p->>'point_index')::integer;
      IF point_number > point_count OR (p->>'repetition')::integer > repetition_count THEN
        RAISE EXCEPTION 'procedure_measurement_grid_mismatch';
      END IF;

      -- A published percentage applies to the instrument range at execution.
      expected_reference = CASE (plan->'points'->>(point_number - 1))::float
        WHEN 0 THEN inst.range_min
        WHEN 100 THEN inst.range_max
        ELSE inst.range_min + span * ((plan->'points'->>(point_number - 1))::float / 100)
      END;
      IF abs(expected_reference - reference_value) / span > 1e-12 THEN
        RAISE EXCEPTION 'procedure_measurement_grid_mismatch';
      END IF;
      reference_value = expected_reference;
      canonical_points = canonical_points || jsonb_set(p, '{reference}', to_jsonb(reference_value));
    END IF;

    err = abs((p->>'indicated')::float - reference_value) / span * 100;
    uncertainty = (p->>'uncertainty')::float / span * 100;

    IF err::text IN ('NaN', 'Infinity', '-Infinity')
      OR uncertainty::text IN ('NaN', 'Infinity', '-Infinity') THEN
      RAISE EXCEPTION 'Medição não finita';
    END IF;

    IF p->>'phase' = phase THEN
      worst = greatest(worst, err + uncertainty);
    END IF;
  END LOOP;

  IF plan IS NOT NULL THEN
    -- Membership and cardinality were checked above. Distinct tuples prove the grid is complete.
    IF (
      SELECT count(DISTINCT (x->>'phase', x->>'cycle', x->>'point_index', x->>'repetition'))
      FROM jsonb_array_elements(canonical_points) x
    ) <> jsonb_array_length(canonical_points) THEN
      RAISE EXCEPTION 'procedure_measurement_grid_mismatch';
    END IF;
    NEW.points = canonical_points;
  ELSE
    FOR p IN
      SELECT DISTINCT jsonb_build_object('phase', x->>'phase')
      FROM jsonb_array_elements(NEW.points) x
    LOOP
      FOR seen IN 0..4 LOOP
        IF (
          SELECT count(*)
          FROM jsonb_array_elements(NEW.points) x
          WHERE x->>'phase' = p->>'phase'
            AND abs((x->>'reference')::float - (inst.range_min + span * seen / 4)) < 0.000001
            AND x->>'cycle' = 'Ascendente'
        ) <> 1
        OR (
          SELECT count(*)
          FROM jsonb_array_elements(NEW.points) x
          WHERE x->>'phase' = p->>'phase'
            AND abs((x->>'reference')::float - (inst.range_min + span * seen / 4)) < 0.000001
            AND x->>'cycle' = 'Descendente'
        ) <> 1 THEN
          RAISE EXCEPTION 'Pontos padrão incompletos ou duplicados';
        END IF;
      END LOOP;
    END LOOP;
  END IF;

  NEW.max_error = worst;
  NEW.result = CASE WHEN worst <= inst.tolerance THEN 'Aprovado' ELSE 'Reprovado' END;

  UPDATE public.instruments
  SET last_result = NEW.result,
      last_calibration = CASE
        WHEN NEW.result = 'Aprovado' THEN NEW.execution_date
        ELSE last_calibration
      END,
      next_calibration = CASE
        WHEN NEW.result = 'Aprovado'
          THEN (NEW.execution_date + make_interval(months => inst.frequency_months))::date
        ELSE next_calibration
      END
  WHERE id = inst.id
    AND (last_calibration IS NULL OR NEW.execution_date >= last_calibration)
    AND NOT EXISTS (
      SELECT 1
      FROM public.calibrations AS previous
      WHERE previous.instrument_id = inst.id
        AND previous.execution_date > NEW.execution_date
    );

  RETURN NEW;
END;
$$;

COMMIT;
