ALTER TABLE public.calibrations ADD COLUMN reference_exception_reason TEXT;

CREATE TABLE public.reference_certificate_invalidations (
  certificate_id UUID PRIMARY KEY
    CONSTRAINT reference_invalidations_certificate_fkey
    REFERENCES public.reference_standard_certificates(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL,
  invalidated_by UUID NOT NULL,
  invalidated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  reason TEXT NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 10 AND 1000 AND reason ~ '[^[:space:]]')
);

ALTER TABLE public.reference_certificate_invalidations ENABLE ROW LEVEL SECURITY;
CREATE POLICY reference_invalidations_read
  ON public.reference_certificate_invalidations FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.reference_certificate_invalidations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.reference_certificate_invalidations TO authenticated;

-- Serialize invalidation against reference validation using the same standard row.
CREATE FUNCTION public.invalidate_reference_certificate(target_certificate UUID, invalidation_reason TEXT)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor UUID := auth.uid();
  reason TEXT := btrim(invalidation_reason);
BEGIN
  IF actor IS NULL OR NOT EXISTS (
    SELECT FROM public.profiles WHERE id = actor AND role = 'admin' FOR SHARE
  ) THEN
    RAISE EXCEPTION 'reference_authorization_required' USING ERRCODE = '42501';
  END IF;
  IF reason IS NULL OR char_length(reason) NOT BETWEEN 10 AND 1000 OR reason !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'reference_reason_required' USING ERRCODE = '22023';
  END IF;

  PERFORM 1
    FROM public.reference_standards AS standard
    JOIN public.reference_standard_certificates AS certificate ON certificate.standard_id = standard.id
    WHERE certificate.id = target_certificate AND certificate.user_id = actor AND standard.user_id = actor
    FOR UPDATE OF standard;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'reference_certificate_unavailable' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.reference_certificate_invalidations (certificate_id, user_id, invalidated_by, reason)
    VALUES (target_certificate, actor, actor, reason);
END;
$$;

REVOKE ALL ON FUNCTION public.invalidate_reference_certificate(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.invalidate_reference_certificate(UUID, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.apply_calibration_reference()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  instrument public.instruments;
  certificate public.reference_standard_certificates;
  standard public.reference_standards;
  actor UUID := auth.uid();
  reason TEXT := NULLIF(btrim(NEW.reference_exception_reason), '');
BEGIN
  NEW.reference_snapshot := NULL;
  NEW.reference_exception_reason := NULL;
  IF NEW.reference_certificate_id IS NULL THEN
    IF reason IS NOT NULL THEN
      RAISE EXCEPTION 'reference_exception_not_applicable' USING ERRCODE = '22023';
    END IF;
    RETURN NEW;
  END IF;

  SELECT * INTO instrument FROM public.instruments
    WHERE id = NEW.instrument_id AND user_id = NEW.user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'reference_instrument_unavailable' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO certificate FROM public.reference_standard_certificates
    WHERE id = NEW.reference_certificate_id AND user_id = NEW.user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'reference_certificate_unavailable' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO standard FROM public.reference_standards
    WHERE id = certificate.standard_id AND user_id = NEW.user_id FOR SHARE;
  IF NOT FOUND OR standard.status <> 'Ativo' THEN
    RAISE EXCEPTION 'reference_standard_inactive' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT FROM public.reference_certificate_invalidations WHERE certificate_id = certificate.id
  ) THEN
    RAISE EXCEPTION 'reference_certificate_invalidated' USING ERRCODE = '22023';
  END IF;

  IF NEW.execution_date < certificate.issued_on THEN
    RAISE EXCEPTION 'reference_certificate_outside_validity' USING ERRCODE = '22023';
  END IF;

  IF NEW.execution_date > certificate.valid_until THEN
    IF reason IS NULL THEN
      RAISE EXCEPTION 'reference_certificate_outside_validity' USING ERRCODE = '22023';
    END IF;
    IF actor IS NULL OR actor <> NEW.user_id OR NOT EXISTS (
      SELECT FROM public.profiles WHERE id = actor AND role = 'admin' FOR SHARE
    ) THEN
      RAISE EXCEPTION 'reference_authorization_required' USING ERRCODE = '42501';
    END IF;
    IF char_length(reason) NOT BETWEEN 10 AND 1000 OR reason !~ '[^[:space:]]' THEN
      RAISE EXCEPTION 'reference_reason_required' USING ERRCODE = '22023';
    END IF;
    NEW.reference_exception_reason := reason;
  ELSIF reason IS NOT NULL THEN
    RAISE EXCEPTION 'reference_exception_not_applicable' USING ERRCODE = '22023';
  END IF;

  IF certificate.quantity <> instrument.variable OR standard.quantity <> instrument.variable
     OR btrim(certificate.unit) <> btrim(instrument.unit) OR btrim(standard.unit) <> btrim(instrument.unit) THEN
    RAISE EXCEPTION 'reference_certificate_incompatible_measurement' USING ERRCODE = '22023';
  END IF;

  IF instrument.range_min < greatest(certificate.range_min, standard.range_min)
     OR instrument.range_max > least(certificate.range_max, standard.range_max) THEN
    RAISE EXCEPTION 'reference_certificate_outside_range' USING ERRCODE = '22023';
  END IF;

  NEW.reference_snapshot := jsonb_build_object(
    'standard_code', standard.code, 'standard_description', standard.description,
    'manufacturer', standard.manufacturer, 'model', standard.model, 'serial_number', standard.serial_number,
    'certificate_number', certificate.certificate_number, 'revision', certificate.revision,
    'issuer', certificate.issuer, 'issued_on', certificate.issued_on, 'valid_until', certificate.valid_until,
    'quantity', certificate.quantity, 'unit', certificate.unit,
    'range_min', certificate.range_min, 'range_max', certificate.range_max,
    'uncertainty', certificate.uncertainty, 'scope', certificate.scope,
    'results', certificate.results, 'traceability', certificate.traceability, 'document_url', certificate.document_url
  );
  IF NEW.reference_exception_reason IS NOT NULL THEN
    NEW.reference_snapshot := NEW.reference_snapshot || jsonb_build_object('exception', jsonb_build_object(
      'reason', reason, 'authorized_by', actor, 'authorized_at', clock_timestamp()
    ));
  END IF;
  NEW.standard := format('%s · %s · rev. %s (%s)',
    standard.code, certificate.certificate_number, certificate.revision, certificate.issuer);
  NEW.traceability := certificate.traceability;
  RETURN NEW;
END;
$$;
