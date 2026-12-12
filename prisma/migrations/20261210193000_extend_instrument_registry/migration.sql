ALTER TABLE public.instruments
  ADD COLUMN resolution DOUBLE PRECISION
    CONSTRAINT instruments_resolution_check CHECK (resolution > 0 AND resolution < 'Infinity'::double precision),
  ADD COLUMN criticality TEXT
    CONSTRAINT instruments_criticality_check CHECK (criticality IN ('Baixa', 'Média', 'Alta')),
  ADD COLUMN responsible TEXT
    CONSTRAINT instruments_responsible_check CHECK (responsible !~ '^[[:space:]]*$' AND char_length(responsible) <= 120),
  ADD COLUMN operational_status TEXT
    CONSTRAINT instruments_operational_status_check CHECK (
      operational_status IN ('Em serviço', 'Reserva', 'Manutenção', 'Bloqueado', 'Fora de uso', 'Aguardando calibração')
    );
