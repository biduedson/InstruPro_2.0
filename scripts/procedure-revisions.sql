SELECT gen_random_uuid() AS owner \gset
INSERT INTO public.profiles (id, role, display_name, job_title) VALUES (:'owner', 'user', 'Perfil de teste', 'Cargo de teste');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'owner', false) AS subject \gset
SELECT public.create_calibration_procedure('PROC-PRESS', 'Pressure comparison') AS procedure_id \gset
SELECT set_config('procedure_test.id', :'procedure_id', false) AS procedure_key \gset

DO $$
DECLARE
  procedure_key UUID := current_setting('procedure_test.id')::uuid;
  draft public.calibration_procedure_revisions;
  prior TIMESTAMPTZ;
BEGIN
  SELECT * INTO draft FROM public.calibration_procedure_revisions WHERE procedure_id = procedure_key;
  IF draft.revision IS DISTINCT FROM 1 OR draft.published_at IS NOT NULL OR draft.created_by IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Procedure was not created with its first draft.';
  END IF;
  IF public.start_calibration_procedure_revision(procedure_key) IS DISTINCT FROM draft.id THEN
    RAISE EXCEPTION 'Retry created another open draft.';
  END IF;
  BEGIN
    PERFORM public.publish_calibration_procedure_revision(draft.id, draft.updated_at);
    RAISE EXCEPTION 'Regular account published a revision.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  prior := draft.updated_at;
  PERFORM public.save_calibration_procedure_draft(draft.id, prior,
    '{"title":"Pressure comparison","quantity":"Pressão","unit":"bar","range_min":0,"range_max":100,"method":"Original method"}');
  IF NOT EXISTS (
    SELECT FROM public.calibration_procedure_revisions WHERE id = draft.id AND range_min = 0 AND responsible = ''
  ) THEN
    RAISE EXCEPTION 'Incomplete draft lost its valid data.';
  END IF;
  BEGIN
    PERFORM public.save_calibration_procedure_draft(draft.id, prior, '{"title":"Stale change"}');
    RAISE EXCEPTION 'Stale draft overwrote saved content.';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM <> 'procedure_draft_changed' THEN RAISE; END IF;
  END;
END $$;

RESET ROLE;
UPDATE public.profiles SET role = 'admin' WHERE id = :'owner';
SET ROLE authenticated;

DO $$
DECLARE
  procedure_key UUID := current_setting('procedure_test.id')::uuid;
  draft public.calibration_procedure_revisions;
  published_key UUID;
  next_key UUID;
BEGIN
  SELECT * INTO draft FROM public.calibration_procedure_revisions WHERE procedure_id = procedure_key AND revision = 1;
  BEGIN
    PERFORM public.publish_calibration_procedure_revision(draft.id, draft.updated_at);
    RAISE EXCEPTION 'Incomplete revision was published.';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  PERFORM public.save_calibration_procedure_draft(draft.id, draft.updated_at,
    '{"title":"Pressure comparison","quantity":"Pressão","unit":"bar","range_min":0,"range_max":100,
      "method":"Original method","acceptance_criteria":"Documented limit","responsible":"Laboratory lead"}');
  SELECT * INTO draft FROM public.calibration_procedure_revisions WHERE id = draft.id;
  PERFORM public.publish_calibration_procedure_revision(draft.id, draft.updated_at);
  published_key := draft.id;
  IF NOT EXISTS (SELECT FROM public.calibration_procedure_revisions
    WHERE id = published_key AND published_by = auth.uid() AND published_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Publication audit is missing.';
  END IF;

  next_key := public.start_calibration_procedure_revision(procedure_key);
  SELECT * INTO draft FROM public.calibration_procedure_revisions WHERE id = next_key;
  IF draft.revision IS DISTINCT FROM 2 OR draft.method IS DISTINCT FROM 'Original method' OR draft.published_at IS NOT NULL THEN
    RAISE EXCEPTION 'Next draft did not inherit the published scope.';
  END IF;
  PERFORM public.save_calibration_procedure_draft(next_key, draft.updated_at, '{"title":"Updated comparison","method":"New method"}');

  SELECT * INTO draft FROM public.calibration_procedure_revisions WHERE id = published_key;
  BEGIN
    PERFORM public.save_calibration_procedure_draft(published_key, draft.updated_at, '{"title":"Historical edit"}');
    RAISE EXCEPTION 'Published revision changed.';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM <> 'procedure_draft_changed' THEN RAISE; END IF;
  END;
  IF (SELECT method FROM public.calibration_procedure_revisions WHERE id = published_key) IS DISTINCT FROM 'Original method' THEN
    RAISE EXCEPTION 'Historical method was not preserved.';
  END IF;
  IF has_table_privilege('authenticated', 'public.calibration_procedure_revisions', 'DELETE')
    OR has_table_privilege('authenticated', 'public.calibration_procedure_revisions', 'UPDATE') THEN
    RAISE EXCEPTION 'Procedure versions are editable outside the workflow.';
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', gen_random_uuid()::text, false) AS other_owner \gset
DO $$ BEGIN
  IF EXISTS (SELECT FROM public.calibration_procedures) OR EXISTS (SELECT FROM public.calibration_procedure_revisions) THEN
    RAISE EXCEPTION 'Procedures are visible across accounts.';
  END IF;
END $$;
