CREATE TABLE public.reference_standards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid(),
  code TEXT NOT NULL CHECK (btrim(code) <> '' AND char_length(code) <= 80),
  description TEXT NOT NULL CHECK (btrim(description) <> '' AND char_length(description) <= 160),
  manufacturer TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  serial_number TEXT NOT NULL DEFAULT '',
  quantity TEXT NOT NULL CHECK (quantity IN ('Pressão', 'Temperatura', 'Vazão', 'Nível')),
  unit TEXT NOT NULL CHECK (btrim(unit) <> '' AND char_length(unit) <= 32),
  range_min DOUBLE PRECISION NOT NULL CHECK (range_min > '-Infinity'::double precision),
  range_max DOUBLE PRECISION NOT NULL CHECK (range_max < 'Infinity'::double precision AND range_max > range_min),
  resolution DOUBLE PRECISION CHECK (resolution > 0 AND resolution < 'Infinity'::double precision),
  uncertainty DOUBLE PRECISION CHECK (uncertainty >= 0 AND uncertainty < 'Infinity'::double precision),
  location TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Ativo' CHECK (status IN ('Ativo', 'Suspenso', 'Inativo')),
  CONSTRAINT reference_standards_owner_code_key UNIQUE (user_id, code),
  CONSTRAINT reference_standards_id_owner_key UNIQUE (id, user_id)
);

CREATE TABLE public.reference_standard_certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  standard_id UUID NOT NULL,
  user_id UUID NOT NULL DEFAULT auth.uid(),
  issuer TEXT NOT NULL CHECK (btrim(issuer) <> ''),
  certificate_number TEXT NOT NULL CHECK (btrim(certificate_number) <> ''),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision BETWEEN 1 AND 999),
  issued_on DATE NOT NULL,
  valid_until DATE NOT NULL CHECK (valid_until >= issued_on),
  quantity TEXT NOT NULL CHECK (quantity IN ('Pressão', 'Temperatura', 'Vazão', 'Nível')),
  unit TEXT NOT NULL CHECK (btrim(unit) <> ''),
  range_min DOUBLE PRECISION NOT NULL CHECK (range_min > '-Infinity'::double precision),
  range_max DOUBLE PRECISION NOT NULL CHECK (range_max < 'Infinity'::double precision AND range_max > range_min),
  uncertainty DOUBLE PRECISION NOT NULL CHECK (uncertainty >= 0 AND uncertainty < 'Infinity'::double precision),
  scope TEXT NOT NULL CHECK (btrim(scope) <> ''),
  results TEXT NOT NULL DEFAULT '',
  traceability TEXT NOT NULL CHECK (btrim(traceability) <> ''),
  document_url TEXT CHECK (document_url LIKE 'https://%' AND char_length(document_url) <= 2048),
  CONSTRAINT reference_certificates_standard_owner_fkey
    FOREIGN KEY (standard_id, user_id) REFERENCES public.reference_standards (id, user_id) ON DELETE RESTRICT,
  CONSTRAINT reference_certificates_revision_key UNIQUE (standard_id, issuer, certificate_number, revision)
);

ALTER TABLE public.reference_standards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reference_standard_certificates ENABLE ROW LEVEL SECURITY;

CREATE POLICY reference_standards_read
  ON public.reference_standards FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY reference_standards_add
  ON public.reference_standards FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY reference_standards_edit
  ON public.reference_standards FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY reference_certificates_read
  ON public.reference_standard_certificates FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY reference_certificates_add
  ON public.reference_standard_certificates FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

REVOKE ALL ON public.reference_standards, public.reference_standard_certificates FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.reference_standards, public.reference_standard_certificates TO authenticated;
GRANT UPDATE (code, description, manufacturer, model, serial_number, quantity, unit, range_min, range_max, resolution, uncertainty, location, status)
  ON public.reference_standards TO authenticated;
