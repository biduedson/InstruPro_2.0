ALTER TABLE public.reference_standard_certificates
  ADD CONSTRAINT reference_certificates_id_owner_key UNIQUE (id, user_id);

CREATE TABLE public.reference_certificate_pdfs (
  certificate_id UUID PRIMARY KEY,
  user_id UUID NOT NULL DEFAULT auth.uid(),
  content BYTEA NOT NULL CHECK (
    octet_length(content) BETWEEN 6 AND 5242880
    AND substring(content FROM 1 FOR 5) = decode('255044462d', 'hex')
  ),
  CONSTRAINT reference_pdfs_certificate_owner_key UNIQUE (certificate_id, user_id),
  CONSTRAINT reference_certificate_pdfs_certificate_owner_fkey
    FOREIGN KEY (certificate_id, user_id)
    REFERENCES public.reference_standard_certificates(id, user_id) ON DELETE RESTRICT
);

ALTER TABLE public.reference_certificate_pdfs ENABLE ROW LEVEL SECURITY;

CREATE POLICY reference_certificate_pdfs_read
  ON public.reference_certificate_pdfs FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE POLICY reference_certificate_pdfs_add
  ON public.reference_certificate_pdfs FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

REVOKE ALL ON public.reference_certificate_pdfs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.reference_certificate_pdfs TO authenticated;
GRANT INSERT (certificate_id, content) ON public.reference_certificate_pdfs TO authenticated;
