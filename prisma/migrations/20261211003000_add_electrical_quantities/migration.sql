ALTER TABLE public.instruments
  DROP CONSTRAINT instruments_variable_check,
  ADD CONSTRAINT instruments_variable_check CHECK (variable IN ('Pressão', 'Temperatura', 'Vazão', 'Nível', 'Tensão elétrica', 'Corrente elétrica', 'Resistência elétrica'));

ALTER TABLE public.reference_standards
  DROP CONSTRAINT reference_standards_quantity_check,
  ADD CONSTRAINT reference_standards_quantity_check CHECK (quantity IN ('Pressão', 'Temperatura', 'Vazão', 'Nível', 'Tensão elétrica', 'Corrente elétrica', 'Resistência elétrica'));

ALTER TABLE public.reference_standard_certificates
  DROP CONSTRAINT reference_standard_certificates_quantity_check,
  ADD CONSTRAINT reference_standard_certificates_quantity_check CHECK (quantity IN ('Pressão', 'Temperatura', 'Vazão', 'Nível', 'Tensão elétrica', 'Corrente elétrica', 'Resistência elétrica'));

ALTER TABLE public.calibration_procedure_revisions
  DROP CONSTRAINT calibration_procedure_revisions_quantity_check,
  ADD CONSTRAINT calibration_procedure_revisions_quantity_check CHECK (quantity IN ('Pressão', 'Temperatura', 'Vazão', 'Nível', 'Tensão elétrica', 'Corrente elétrica', 'Resistência elétrica'));
