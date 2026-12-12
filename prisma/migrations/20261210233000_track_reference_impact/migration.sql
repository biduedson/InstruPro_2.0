CREATE TABLE public.reference_impact_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  calibration_id UUID NOT NULL
    CONSTRAINT reference_impact_events_calibration_fkey REFERENCES public.calibrations(id) ON DELETE RESTRICT,
  certificate_id UUID NOT NULL
    CONSTRAINT reference_impact_events_invalidation_fkey REFERENCES public.reference_certificate_invalidations(certificate_id) ON DELETE RESTRICT,
  user_id UUID NOT NULL,
  recorded_by UUID NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  outcome TEXT NOT NULL CHECK (outcome IN ('Em análise', 'Sem impacto', 'Recalibração necessária', 'Retirada do certificado necessária')),
  responsible TEXT NOT NULL CHECK (char_length(responsible) BETWEEN 1 AND 120 AND responsible ~ '[^[:space:]]'),
  notes TEXT NOT NULL CHECK (char_length(notes) BETWEEN 10 AND 2000 AND notes ~ '[^[:space:]]'),
  evidence_url TEXT CHECK (evidence_url LIKE 'https://%' AND char_length(evidence_url) <= 2048)
);

CREATE INDEX reference_impact_events_calibration_history
  ON public.reference_impact_events (calibration_id, id DESC);
CREATE UNIQUE INDEX reference_impact_events_one_final_decision
  ON public.reference_impact_events (calibration_id) WHERE outcome <> 'Em análise';

ALTER TABLE public.reference_impact_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY reference_impact_events_read
  ON public.reference_impact_events FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.reference_impact_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.reference_impact_events TO authenticated;

CREATE FUNCTION public.record_reference_impact(
  target_certificate UUID, target_calibration UUID, review_outcome TEXT,
  review_responsible TEXT, review_notes TEXT, review_evidence_url TEXT DEFAULT NULL
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor UUID := auth.uid();
  responsible_name TEXT := regexp_replace(review_responsible, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  decision_notes TEXT := regexp_replace(review_notes, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  evidence TEXT := NULLIF(btrim(review_evidence_url), '');
  previous public.reference_impact_events;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'impact_authorization_required' USING ERRCODE = '42501';
  END IF;
  IF review_outcome IS NULL
      OR review_outcome NOT IN ('Em análise', 'Sem impacto', 'Recalibração necessária', 'Retirada do certificado necessária')
      OR responsible_name IS NULL OR char_length(responsible_name) NOT BETWEEN 1 AND 120
      OR decision_notes IS NULL OR char_length(decision_notes) NOT BETWEEN 10 AND 2000
      OR (evidence IS NOT NULL AND (evidence NOT LIKE 'https://%' OR char_length(evidence) > 2048)) THEN
    RAISE EXCEPTION 'impact_details_invalid' USING ERRCODE = '22023';
  END IF;
  IF review_outcome <> 'Em análise' AND NOT EXISTS (
    SELECT FROM public.profiles WHERE id = actor AND role = 'admin' FOR SHARE
  ) THEN
    RAISE EXCEPTION 'impact_authorization_required' USING ERRCODE = '42501';
  END IF;

  -- Serialize reviews for this calibration and bind each event to its actual invalidation.
  PERFORM 1
    FROM public.calibrations AS calibration
    JOIN public.reference_certificate_invalidations AS invalidation
      ON invalidation.certificate_id = calibration.reference_certificate_id
    WHERE calibration.id = target_calibration AND calibration.user_id = actor
      AND invalidation.certificate_id = target_certificate AND invalidation.user_id = actor
    FOR UPDATE OF calibration;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'impact_calibration_unavailable' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO previous FROM public.reference_impact_events
    WHERE calibration_id = target_calibration ORDER BY id DESC LIMIT 1;
  IF FOUND THEN
    IF previous.outcome = review_outcome AND previous.recorded_by = actor
        AND previous.responsible = responsible_name AND previous.notes = decision_notes
        AND previous.evidence_url IS NOT DISTINCT FROM evidence THEN
      RETURN;
    END IF;
    IF previous.outcome <> 'Em análise' THEN
      RAISE EXCEPTION 'impact_review_closed' USING ERRCODE = '22023';
    END IF;
  END IF;

  INSERT INTO public.reference_impact_events (
    calibration_id, certificate_id, user_id, recorded_by, outcome, responsible, notes, evidence_url
  ) VALUES (target_calibration, target_certificate, actor, actor, review_outcome, responsible_name, decision_notes, evidence);
END;
$$;

REVOKE ALL ON FUNCTION public.record_reference_impact(UUID, UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_reference_impact(UUID, UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated;
