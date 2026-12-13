BEGIN;

ALTER TABLE public.workspace_units
  ADD COLUMN calibration_review_required boolean NOT NULL DEFAULT false;

ALTER TABLE public.calibrations
  ADD COLUMN review_state text NOT NULL DEFAULT 'released',
  ADD CONSTRAINT calibrations_review_state_check CHECK (
    review_state IN ('released', 'pending_review', 'pending_approval', 'rejected')
    AND (workspace_unit_id IS NOT NULL OR review_state = 'released')
  );

CREATE INDEX calibrations_pending_by_unit ON public.calibrations (workspace_unit_id, created_at DESC)
  WHERE review_state <> 'released';

CREATE TABLE public.calibration_review_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  calibration_id uuid NOT NULL REFERENCES public.calibrations(id),
  actor_id uuid NOT NULL,
  actor_name text NOT NULL,
  action text NOT NULL CHECK (action IN ('submit', 'review', 'approve', 'reject')),
  from_state text,
  to_state text NOT NULL,
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 1000),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (calibration_id, action)
);

CREATE FUNCTION workspace_private.can_view_calibration_review(target_unit uuid, author uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT workspace_private.can_use_instrument_unit(target_unit, false) AND (
    author = (SELECT auth.uid())
    OR workspace_private.manages_unit(target_unit, false)
    OR EXISTS (
      SELECT FROM public.workspace_unit_members
      WHERE unit_id = target_unit AND account_id = (SELECT auth.uid())
        AND accepted_at IS NOT NULL AND role IN ('reviewer', 'approver', 'auditor')
    )
  );
$$;

REVOKE ALL ON FUNCTION workspace_private.can_view_calibration_review(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION workspace_private.can_view_calibration_review(uuid, uuid) TO authenticated;

ALTER POLICY calibrations_read_scope ON public.calibrations USING (
  (workspace_unit_id IS NULL AND user_id = (SELECT auth.uid()))
  OR (review_state = 'released' AND workspace_private.can_use_instrument_unit(workspace_unit_id, false))
  OR workspace_private.can_view_calibration_review(workspace_unit_id, user_id)
);

ALTER TABLE public.calibration_review_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.calibration_review_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.calibration_review_events TO authenticated;

CREATE POLICY calibration_review_events_read ON public.calibration_review_events FOR SELECT TO authenticated USING (
  EXISTS (
    SELECT FROM public.calibrations AS calibration
    WHERE calibration.id = calibration_id
      AND workspace_private.can_view_calibration_review(calibration.workspace_unit_id, calibration.user_id)
  )
);

CREATE FUNCTION workspace_private.keep_calibration_review_history()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'calibration_review_history_immutable' USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION workspace_private.keep_calibration_review_history() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER keep_calibration_review_history
  BEFORE UPDATE OR DELETE OR TRUNCATE ON public.calibration_review_events
  FOR EACH STATEMENT EXECUTE FUNCTION workspace_private.keep_calibration_review_history();

CREATE FUNCTION public.set_unit_calibration_review(target_unit uuid, required boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF required IS NULL OR NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'calibration_review_policy_forbidden' USING ERRCODE = '42501';
  END IF;
  PERFORM FROM public.workspace_units WHERE id = target_unit FOR NO KEY UPDATE;
  IF NOT workspace_private.manages_unit(target_unit, false) THEN
    RAISE EXCEPTION 'calibration_review_policy_forbidden' USING ERRCODE = '42501';
  END IF;
  UPDATE public.workspace_units SET calibration_review_required = required WHERE id = target_unit;
END;
$$;

CREATE FUNCTION workspace_private.set_calibration_review_state()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  NEW.review_state := CASE WHEN EXISTS (
    SELECT FROM public.workspace_units
    WHERE id = NEW.workspace_unit_id AND calibration_review_required
  ) THEN 'pending_review' ELSE 'released' END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_calibration_review_state_before
  BEFORE INSERT ON public.calibrations
  FOR EACH ROW EXECUTE FUNCTION workspace_private.set_calibration_review_state();

CREATE FUNCTION workspace_private.log_calibration_submission()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.calibration_review_events
    (calibration_id, actor_id, actor_name, action, to_state, reason)
  VALUES (NEW.id, NEW.user_id, coalesce((SELECT display_name FROM public.profiles WHERE id = NEW.user_id), ''),
    'submit', 'pending_review', 'Enviada para revisão pela política da unidade.');
  RETURN NEW;
END;
$$;

CREATE TRIGGER log_calibration_submission_after
  AFTER INSERT ON public.calibrations
  FOR EACH ROW WHEN (NEW.review_state = 'pending_review')
  EXECUTE FUNCTION workspace_private.log_calibration_submission();

CREATE OR REPLACE FUNCTION workspace_private.enforce_instrument_write_scope()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  intended_unit uuid;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.user_id IS DISTINCT FROM NEW.user_id THEN
      RAISE EXCEPTION 'instrument_scope_immutable' USING ERRCODE = '42501';
    END IF;
    IF OLD.workspace_unit_id IS DISTINCT FROM NEW.workspace_unit_id AND (
      OLD.workspace_unit_id IS NOT NULL OR NEW.workspace_unit_id IS NULL OR NOT EXISTS (
        SELECT FROM public.instrument_events
        WHERE instrument_id = OLD.id AND kind = 'transferred' AND workspace_unit_id = NEW.workspace_unit_id
          AND owner_id = OLD.user_id AND actor_id = auth.uid()
      )
    ) THEN
      RAISE EXCEPTION 'instrument_scope_immutable' USING ERRCODE = '42501';
    END IF;
  END IF;
  intended_unit := CASE WHEN TG_OP = 'DELETE' THEN OLD.workspace_unit_id ELSE NEW.workspace_unit_id END;
  IF auth.uid() IS NOT NULL AND NOT public.can_operate_instrument_scope(intended_unit) THEN
    -- Approval projects only metrological fields through the nested calibration trigger.
    IF TG_OP = 'UPDATE' AND pg_trigger_depth() = 2
      AND (to_jsonb(NEW) - ARRAY['last_result', 'last_calibration', 'next_calibration'])
        IS NOT DISTINCT FROM (to_jsonb(OLD) - ARRAY['last_result', 'last_calibration', 'next_calibration'])
      AND EXISTS (
        SELECT FROM public.calibrations AS calibration
        JOIN public.calibration_review_events AS event ON event.calibration_id = calibration.id
        WHERE calibration.instrument_id = NEW.id AND calibration.workspace_unit_id = intended_unit
          AND calibration.review_state = 'released' AND event.action = 'approve' AND event.actor_id = auth.uid()
      ) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'workspace_write_forbidden' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION workspace_private.project_released_calibration()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.review_state <> 'released' OR (TG_OP = 'UPDATE' AND OLD.review_state = 'released') THEN
    RETURN NEW;
  END IF;
  UPDATE public.instruments
  SET last_result = NEW.result,
      last_calibration = CASE WHEN NEW.result = 'Aprovado' THEN NEW.execution_date ELSE last_calibration END,
      next_calibration = CASE WHEN NEW.result = 'Aprovado'
        THEN (NEW.execution_date + make_interval(months => frequency_months))::date ELSE next_calibration END
  WHERE id = NEW.instrument_id
    AND (last_calibration IS NULL OR NEW.execution_date >= last_calibration)
    AND NOT EXISTS (
      SELECT 1 FROM public.calibrations AS previous
      WHERE previous.instrument_id = NEW.instrument_id AND previous.review_state = 'released'
        AND previous.execution_date > NEW.execution_date
    );
  RETURN NEW;
END;
$$;

CREATE TRIGGER project_released_calibration_after
  AFTER INSERT OR UPDATE OF review_state ON public.calibrations
  FOR EACH ROW EXECUTE FUNCTION workspace_private.project_released_calibration();

CREATE FUNCTION public.transition_calibration_review(
  target_calibration uuid, expected_state text, decision text, decision_reason text
)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  actor_role text;
  actor_label text;
  calibration public.calibrations;
  next_state text;
  required_role text;
  reason text := btrim(decision_reason);
BEGIN
  IF actor IS NULL OR decision IS NULL OR decision NOT IN ('accept', 'reject')
    OR reason IS NULL OR char_length(reason) NOT BETWEEN 1 AND 1000 OR reason !~ '[^[:space:]]'
    OR expected_state IS NULL OR expected_state NOT IN ('pending_review', 'pending_approval') THEN
    RAISE EXCEPTION 'calibration_review_invalid' USING ERRCODE = '22023';
  END IF;
  required_role := CASE expected_state WHEN 'pending_review' THEN 'reviewer' ELSE 'approver' END;

  SELECT * INTO calibration FROM public.calibrations WHERE id = target_calibration;
  IF NOT FOUND OR calibration.workspace_unit_id IS NULL OR calibration.user_id = actor OR NOT EXISTS (
    SELECT FROM public.workspace_unit_members
    WHERE unit_id = calibration.workspace_unit_id AND account_id = actor
      AND accepted_at IS NOT NULL AND role = required_role
  ) THEN
    RAISE EXCEPTION 'calibration_review_forbidden' USING ERRCODE = '42501';
  END IF;

  PERFORM FROM public.workspace_units WHERE id = calibration.workspace_unit_id FOR NO KEY UPDATE;
  SELECT role INTO actor_role FROM public.workspace_unit_members
    WHERE unit_id = calibration.workspace_unit_id AND account_id = actor AND accepted_at IS NOT NULL;
  IF actor_role IS DISTINCT FROM required_role THEN
    RAISE EXCEPTION 'calibration_review_forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT display_name INTO actor_label FROM public.profiles WHERE id = actor;

  PERFORM FROM public.instruments WHERE id = calibration.instrument_id FOR UPDATE;
  SELECT * INTO calibration FROM public.calibrations WHERE id = target_calibration FOR UPDATE;
  IF NOT FOUND OR calibration.review_state IS DISTINCT FROM expected_state THEN
    RAISE EXCEPTION 'calibration_review_state_changed' USING ERRCODE = '23514';
  END IF;
  IF expected_state = 'pending_approval' AND EXISTS (
    SELECT FROM public.calibration_review_events WHERE calibration_id = target_calibration
      AND action = 'review' AND actor_id = actor
  ) THEN
    RAISE EXCEPTION 'calibration_review_independence_required' USING ERRCODE = '42501';
  END IF;

  next_state := CASE
    WHEN decision = 'reject' THEN 'rejected'
    WHEN expected_state = 'pending_review' THEN 'pending_approval'
    ELSE 'released'
  END;
  IF next_state = 'released' AND calibration.reference_certificate_id IS NOT NULL THEN
    -- Reference invalidation locks the same standard before registering its decision.
    PERFORM FROM public.reference_standards AS standard
      JOIN public.reference_standard_certificates AS certificate ON certificate.standard_id = standard.id
      WHERE certificate.id = calibration.reference_certificate_id FOR SHARE OF standard;
    IF EXISTS (SELECT FROM public.reference_certificate_invalidations
      WHERE certificate_id = calibration.reference_certificate_id) THEN
      RAISE EXCEPTION 'calibration_review_reference_invalidated' USING ERRCODE = '23514';
    END IF;
  END IF;

  INSERT INTO public.calibration_review_events
    (calibration_id, actor_id, actor_name, action, from_state, to_state, reason)
  VALUES (calibration.id, actor, coalesce(actor_label, ''),
    CASE WHEN decision = 'reject' THEN 'reject'
      WHEN expected_state = 'pending_review' THEN 'review' ELSE 'approve' END,
    expected_state, next_state, reason);
  UPDATE public.calibrations SET review_state = next_state WHERE id = calibration.id;
  RETURN next_state;
END;
$$;

REVOKE ALL ON FUNCTION workspace_private.set_calibration_review_state(),
  workspace_private.log_calibration_submission(), workspace_private.project_released_calibration()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_unit_calibration_review(uuid, boolean),
  public.transition_calibration_review(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_unit_calibration_review(uuid, boolean),
  public.transition_calibration_review(uuid, text, text, text) TO authenticated;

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

  RETURN NEW;
END;
$$;

COMMIT;
