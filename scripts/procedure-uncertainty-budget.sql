DO $$ BEGIN
  IF NOT EXISTS (
    SELECT FROM public.calibration_procedure_revisions AS revision
    JOIN public.calibration_procedures AS procedure ON revision.procedure_id = procedure.id
    WHERE procedure.code = 'PROC-PLAN' AND revision.revision = 1 AND revision.published_at IS NOT NULL
      AND revision.uncertainty_budget IS NULL
  ) THEN
    RAISE EXCEPTION 'Historical publications acquired a budget.';
  END IF;
END $$;

SELECT gen_random_uuid() AS budget_owner \gset
INSERT INTO public.profiles (id, role, display_name, job_title) VALUES (:'budget_owner', 'admin', 'Perfil de teste', 'Cargo de teste');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'budget_owner', false) AS subject \gset
SELECT set_config('budget_test.procedure', public.create_calibration_procedure('PROC-BUDGET', 'Uncertainty budget')::text, false) AS procedure_key \gset

DO $$
DECLARE
  procedure_key UUID := current_setting('budget_test.procedure')::uuid;
  draft public.calibration_procedure_revisions;
  first_id UUID;
  next_id UUID;
  calculated JSONB;
  malformed JSONB;
  payload JSONB := '{"title":"Uncertainty budget","quantity":"Pressão","unit":"bar","range_min":0,"range_max":100,
    "method":"Comparison","acceptance_criteria":"Approved limit","responsible":"Lab lead"}';
  budget JSONB := '{"coverage_factor":2,"combined_uncertainty":999,"expanded_uncertainty":999,"components":[
    {"description":"Standard","unit":"bar","basis":"standard","magnitude":1,"sensitivity":-2},
    {"description":"Resolution","unit":"bar","basis":"rectangular","magnitude":3,"sensitivity":0.5},
    {"description":"Environment","unit":"bar","basis":"triangular","magnitude":6,"sensitivity":0.5},
    {"description":"Certificate","unit":"bar","basis":"expanded","magnitude":2,"sensitivity":0.5,"source_coverage_factor":2}
  ]}';
BEGIN
  SELECT * INTO draft FROM public.calibration_procedure_revisions WHERE procedure_id = procedure_key;
  first_id := draft.id;
  FOR malformed IN SELECT unnest(ARRAY[
    jsonb_set(budget, '{coverage_factor}', '0'),
    jsonb_set(budget, '{components,0,magnitude}', '-1'),
    jsonb_set(budget, '{components,3,source_coverage_factor}', 'null')
  ]) LOOP
    BEGIN
      PERFORM public.save_calibration_procedure_draft(first_id, draft.updated_at, payload || jsonb_build_object('uncertainty_budget', malformed));
      RAISE EXCEPTION 'An invalid uncertainty budget was accepted.';
    EXCEPTION WHEN invalid_parameter_value THEN
      IF SQLERRM <> 'procedure_uncertainty_invalid' THEN RAISE; END IF;
    END;
  END LOOP;

  PERFORM public.save_calibration_procedure_draft(first_id, draft.updated_at, payload || jsonb_build_object('uncertainty_budget', budget));
  SELECT * INTO draft FROM public.calibration_procedure_revisions WHERE id = first_id;
  calculated := draft.uncertainty_budget;
  IF abs((calculated->>'combined_uncertainty')::numeric - sqrt(6.5::numeric)) > 0.000000000001
    OR abs((calculated->>'expanded_uncertainty')::numeric - 2 * sqrt(6.5::numeric)) > 0.000000000001
    OR jsonb_array_length(calculated->'components') <> 4 THEN
    RAISE EXCEPTION 'Uncertainty values were not derived from the components.';
  END IF;

  PERFORM public.publish_calibration_procedure_revision(first_id, draft.updated_at);
  next_id := public.start_calibration_procedure_revision(procedure_key);
  SELECT * INTO draft FROM public.calibration_procedure_revisions WHERE id = next_id;
  IF draft.uncertainty_budget IS DISTINCT FROM calculated THEN
    RAISE EXCEPTION 'Next revision did not inherit the saved budget.';
  END IF;
  PERFORM public.save_calibration_procedure_draft(next_id, draft.updated_at, payload || '{"uncertainty_budget":null}');
  IF EXISTS (SELECT FROM public.calibration_procedure_revisions WHERE id = next_id AND uncertainty_budget IS NOT NULL)
    OR (SELECT uncertainty_budget FROM public.calibration_procedure_revisions WHERE id = first_id) IS DISTINCT FROM calculated THEN
    RAISE EXCEPTION 'Clearing the draft budget affected a publication.';
  END IF;
END $$;
