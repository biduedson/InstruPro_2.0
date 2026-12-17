DO $$ BEGIN
  IF NOT EXISTS (
    SELECT FROM public.calibration_procedure_revisions AS revision
    JOIN public.calibration_procedures AS procedure ON revision.procedure_id = procedure.id
    WHERE procedure.code = 'PROC-PRESS' AND revision.revision = 1
      AND revision.published_at IS NOT NULL AND revision.measurement_plan IS NULL
  ) THEN
    RAISE EXCEPTION 'A prior publication gained a configuration it never had.';
  END IF;
END $$;

SELECT gen_random_uuid() AS plan_owner \gset
INSERT INTO public.profiles (id, role, display_name, job_title) VALUES (:'plan_owner', 'admin', 'Perfil de teste', 'Cargo de teste');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'plan_owner', false) AS subject \gset
SELECT set_config('measurement_test.procedure', public.create_calibration_procedure('PROC-PLAN', 'Measurement plan')::text, false) AS procedure_key \gset

DO $$
DECLARE
  procedure_key UUID := current_setting('measurement_test.procedure')::uuid;
  draft public.calibration_procedure_revisions;
  first_id UUID;
  second_id UUID;
  custom JSONB := '{"points":[0,12.5,100],"cycles":["Descendente"],"repetitions":2,"phases":["As Found","As Left"]}';
  payload JSONB := '{"title":"Measurement plan","quantity":"Pressão","unit":"bar","range_min":0,"range_max":100,
    "method":"Comparison","acceptance_criteria":"Approved limit","responsible":"Lab lead"}';
  invalid JSONB;
BEGIN
  SELECT * INTO draft FROM public.calibration_procedure_revisions WHERE procedure_id = procedure_key AND revision = 1;
  IF draft.measurement_plan IS DISTINCT FROM '{"points":[0,25,50,75,100],"cycles":["Ascendente","Descendente"],"repetitions":1,"phases":["As Found"]}'::jsonb THEN
    RAISE EXCEPTION 'New drafts did not get the baseline configuration.';
  END IF;
  first_id := draft.id;
  FOR invalid IN SELECT unnest(ARRAY[
    jsonb_set(custom, '{points}', '[0,12.5,12.5,100]'),
    jsonb_set(custom, '{points}', '[0,101]'),
    jsonb_set(custom, '{phases}', '[]'),
    jsonb_set(custom, '{repetitions}', '1.5'),
    jsonb_set(custom, '{repetitions}', '17'),
    jsonb_set(custom, '{cycles}', '["Descendente","Descendente"]')
  ]) LOOP
    BEGIN
      PERFORM public.save_calibration_procedure_draft(first_id, draft.updated_at, payload || jsonb_build_object('measurement_plan', invalid));
      RAISE EXCEPTION 'Invalid measurement plan was accepted: %', invalid;
    EXCEPTION WHEN check_violation THEN NULL;
    END;
  END LOOP;

  PERFORM public.save_calibration_procedure_draft(first_id, draft.updated_at, payload || jsonb_build_object('measurement_plan', custom));
  SELECT * INTO draft FROM public.calibration_procedure_revisions WHERE id = first_id;
  PERFORM public.publish_calibration_procedure_revision(first_id, draft.updated_at);
  second_id := public.start_calibration_procedure_revision(procedure_key);
  SELECT * INTO draft FROM public.calibration_procedure_revisions WHERE id = second_id;
  IF draft.measurement_plan IS DISTINCT FROM custom OR draft.published_at IS NOT NULL THEN
    RAISE EXCEPTION 'A new draft did not copy the published configuration.';
  END IF;

  PERFORM public.save_calibration_procedure_draft(second_id, draft.updated_at,
    payload || jsonb_build_object('measurement_plan', jsonb_set(custom, '{repetitions}', '1')));
  IF (SELECT measurement_plan FROM public.calibration_procedure_revisions WHERE id = first_id) IS DISTINCT FROM custom THEN
    RAISE EXCEPTION 'Saving the next draft rewrote the published plan.';
  END IF;
END $$;
