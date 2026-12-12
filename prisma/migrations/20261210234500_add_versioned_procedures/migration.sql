CREATE TABLE public.calibration_procedures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  code TEXT NOT NULL CHECK (char_length(btrim(code)) BETWEEN 1 AND 80),
  CONSTRAINT calibration_procedures_owner_code_key UNIQUE (user_id, code),
  CONSTRAINT calibration_procedures_id_owner_key UNIQUE (id, user_id)
);

CREATE TABLE public.calibration_procedure_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  procedure_id UUID NOT NULL,
  user_id UUID NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  quantity TEXT CHECK (quantity IN ('Pressão', 'Temperatura', 'Vazão', 'Nível')),
  unit TEXT NOT NULL DEFAULT '' CHECK (char_length(unit) <= 32),
  range_min DOUBLE PRECISION CHECK (range_min > '-Infinity'::double precision AND range_min < 'Infinity'::double precision),
  range_max DOUBLE PRECISION CHECK (range_max > '-Infinity'::double precision AND range_max < 'Infinity'::double precision),
  method TEXT NOT NULL DEFAULT '' CHECK (char_length(method) <= 4000),
  acceptance_criteria TEXT NOT NULL DEFAULT '' CHECK (char_length(acceptance_criteria) <= 4000),
  responsible TEXT NOT NULL DEFAULT '' CHECK (char_length(responsible) <= 160),
  created_by UUID NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  published_at TIMESTAMPTZ,
  published_by UUID,
  CONSTRAINT calibration_procedure_revisions_owner_fkey FOREIGN KEY (procedure_id, user_id)
    REFERENCES public.calibration_procedures (id, user_id) ON DELETE RESTRICT,
  CONSTRAINT calibration_procedure_revision_key UNIQUE (procedure_id, revision),
  CONSTRAINT calibration_procedure_revision_range CHECK (range_max > range_min),
  CONSTRAINT calibration_procedure_revision_publication CHECK (
    (published_at IS NULL AND published_by IS NULL)
    OR (published_at IS NOT NULL AND published_by IS NOT NULL AND quantity IS NOT NULL
      AND range_min IS NOT NULL AND range_max IS NOT NULL AND unit ~ '[^[:space:]]'
      AND method ~ '[^[:space:]]' AND acceptance_criteria ~ '[^[:space:]]' AND responsible ~ '[^[:space:]]')
  )
);

CREATE UNIQUE INDEX calibration_procedure_one_draft
  ON public.calibration_procedure_revisions (procedure_id) WHERE published_at IS NULL;

ALTER TABLE public.calibration_procedures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calibration_procedure_revisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY calibration_procedures_read ON public.calibration_procedures
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY calibration_procedure_revisions_read ON public.calibration_procedure_revisions
  FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.calibration_procedures, public.calibration_procedure_revisions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.calibration_procedures, public.calibration_procedure_revisions TO authenticated;

CREATE FUNCTION public.create_calibration_procedure(procedure_code TEXT, initial_title TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor UUID := auth.uid();
  procedure_key UUID;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'procedure_authorization_required' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.calibration_procedures (user_id, code)
    VALUES (actor, btrim(procedure_code)) RETURNING id INTO procedure_key;
  INSERT INTO public.calibration_procedure_revisions (procedure_id, user_id, revision, title, created_by)
    VALUES (procedure_key, actor, 1, btrim(initial_title), actor);
  RETURN procedure_key;
END;
$$;

CREATE FUNCTION public.start_calibration_procedure_revision(target_procedure UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor UUID := auth.uid();
  previous public.calibration_procedure_revisions;
  revision_key UUID;
BEGIN
  PERFORM 1 FROM public.calibration_procedures WHERE id = target_procedure AND user_id = actor FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'procedure_unavailable' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO previous FROM public.calibration_procedure_revisions
    WHERE procedure_id = target_procedure ORDER BY revision DESC LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'procedure_unavailable' USING ERRCODE = '22023';
  END IF;
  IF previous.published_at IS NULL THEN
    RETURN previous.id;
  END IF;

  INSERT INTO public.calibration_procedure_revisions (
    procedure_id, user_id, revision, title, quantity, unit, range_min, range_max, method, acceptance_criteria, responsible, created_by
  ) VALUES (
    target_procedure, actor, previous.revision + 1, previous.title, previous.quantity, previous.unit,
    previous.range_min, previous.range_max, previous.method, previous.acceptance_criteria, previous.responsible, actor
  ) RETURNING id INTO revision_key;
  RETURN revision_key;
END;
$$;

CREATE FUNCTION public.save_calibration_procedure_draft(target_revision UUID, expected_updated_at TIMESTAMPTZ, draft JSONB)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.calibration_procedure_revisions
  SET title = btrim(draft->>'title'), quantity = NULLIF(draft->>'quantity', ''),
      unit = coalesce(btrim(draft->>'unit'), ''),
      range_min = (draft->>'range_min')::double precision, range_max = (draft->>'range_max')::double precision,
      method = coalesce(btrim(draft->>'method'), ''), acceptance_criteria = coalesce(btrim(draft->>'acceptance_criteria'), ''),
      responsible = coalesce(btrim(draft->>'responsible'), ''), updated_at = clock_timestamp()
  WHERE id = target_revision AND user_id = auth.uid() AND published_at IS NULL AND updated_at = expected_updated_at;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'procedure_draft_changed' USING ERRCODE = '22023';
  END IF;
END;
$$;

CREATE FUNCTION public.publish_calibration_procedure_revision(target_revision UUID, expected_updated_at TIMESTAMPTZ)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor UUID := auth.uid();
BEGIN
  IF actor IS NULL OR NOT EXISTS (SELECT FROM public.profiles WHERE id = actor AND role = 'admin' FOR SHARE) THEN
    RAISE EXCEPTION 'procedure_authorization_required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.calibration_procedure_revisions
  SET published_at = clock_timestamp(), published_by = actor, updated_at = clock_timestamp()
  WHERE id = target_revision AND user_id = actor AND published_at IS NULL AND updated_at = expected_updated_at;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'procedure_draft_changed' USING ERRCODE = '22023';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.create_calibration_procedure(TEXT, TEXT),
  public.start_calibration_procedure_revision(UUID),
  public.save_calibration_procedure_draft(UUID, TIMESTAMPTZ, JSONB),
  public.publish_calibration_procedure_revision(UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_calibration_procedure(TEXT, TEXT),
  public.start_calibration_procedure_revision(UUID),
  public.save_calibration_procedure_draft(UUID, TIMESTAMPTZ, JSONB),
  public.publish_calibration_procedure_revision(UUID, TIMESTAMPTZ) TO authenticated;
