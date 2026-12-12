ALTER TABLE public.calibrations
  ADD COLUMN reference_certificate_id UUID
    CONSTRAINT calibrations_reference_certificate_fkey
    REFERENCES public.reference_standard_certificates(id) ON DELETE RESTRICT,
  ADD COLUMN reference_snapshot JSONB,
  ADD CONSTRAINT calibrations_reference_snapshot_check CHECK (
    (reference_certificate_id IS NULL) = (reference_snapshot IS NULL)
    AND (reference_snapshot IS NULL OR jsonb_typeof(reference_snapshot) = 'object')
  );

CREATE INDEX calibrations_reference_certificate
  ON public.calibrations (reference_certificate_id);

-- Lock the instrument before the standard, using the same lock as the decision trigger.
CREATE FUNCTION public.apply_calibration_reference()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  instrument public.instruments;
  certificate public.reference_standard_certificates;
  standard public.reference_standards;
BEGIN
  NEW.reference_snapshot := NULL;
  IF NEW.reference_certificate_id IS NULL THEN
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

  IF NEW.execution_date NOT BETWEEN certificate.issued_on AND certificate.valid_until THEN
    RAISE EXCEPTION 'reference_certificate_outside_validity' USING ERRCODE = '22023';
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
  NEW.standard := format('%s · %s · rev. %s (%s)',
    standard.code, certificate.certificate_number, certificate.revision, certificate.issuer);
  NEW.traceability := certificate.traceability;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_calibration_reference() FROM PUBLIC, anon, authenticated;

-- Alphabetical order ensures canonical reference text exists before validate_calibration_before.
CREATE TRIGGER apply_calibration_reference_before
  BEFORE INSERT ON public.calibrations FOR EACH ROW EXECUTE FUNCTION public.apply_calibration_reference();
