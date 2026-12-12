export const CALIBRATION_VARIABLES = [
  "Pressão",
  "Temperatura",
  "Vazão",
  "Nível",
  "Tensão elétrica",
  "Corrente elétrica",
  "Resistência elétrica",
] as const;

export const CALIBRATION_PHASES = ["As Found", "As Left"] as const;
export const CALIBRATION_CYCLES = ["Ascendente", "Descendente"] as const;

export type CalibrationVariable = (typeof CALIBRATION_VARIABLES)[number];

export const INSTRUMENT_CRITICALITIES = ["Baixa", "Média", "Alta"] as const;

export const INSTRUMENT_OPERATIONAL_STATUSES = [
  "Em serviço",
  "Reserva",
  "Manutenção",
  "Bloqueado",
  "Fora de uso",
  "Aguardando calibração",
] as const;

export type Instrument = {
  id: string;
  tag: string;
  description: string;
  manufacturer: string;
  model: string;
  serial_number: string;
  location: string;
  area: string;
  /** O banco permite qualquer texto; a validação com Zod garante a variável. */
  variable: string;
  range_min: number;
  range_max: number;
  unit: string;
  output_signal: string;
  tolerance: number;
  frequency_months: number;
  last_calibration: string | null;
  next_calibration: string | null;
  technician: string;
  kks: string | null;
  plant: string | null;
  resolution: number | null;
  criticality: (typeof INSTRUMENT_CRITICALITIES)[number] | null;
  responsible: string | null;
  operational_status: (typeof INSTRUMENT_OPERATIONAL_STATUSES)[number] | null;
  last_result: string | null;
};

export type CalibrationSummary = {
  id: string;
  instrument_id: string;
  execution_date: string;
  result: string;
};

export const CALIBRATION_STATUSES = [
  "Em dia",
  "Próximo do vencimento",
  "Vencido",
  "Sem calibração",
  "Reprovado",
] as const;

export type CalibrationStatus = (typeof CALIBRATION_STATUSES)[number];

/**
 * Calcula a situação do instrumento a partir da próxima data de calibração.
 * A janela de "Próximo do vencimento" é de 30 dias, como no sistema original.
 */
export function getCalibrationStatus(
  instrument: Pick<Instrument, "next_calibration" | "last_result">,
  today: string,
): CalibrationStatus {
  if (instrument.last_result === "Reprovado") {
    return "Reprovado";
  }

  if (!instrument.next_calibration) {
    return "Sem calibração";
  }

  const days = Math.round(
    (Date.parse(`${instrument.next_calibration}T12:00:00Z`) -
      Date.parse(`${today}T12:00:00Z`)) /
      86_400_000,
  );

  if (days < 0) {
    return "Vencido";
  }

  return days <= 30 ? "Próximo do vencimento" : "Em dia";
}

/** Applies the same order of operations as the database decision. */
export function getGuardedErrorPercent(
  point: { reference: number; indicated: number; uncertainty: number },
  span: number,
): number {
  const error = Math.abs(point.indicated - point.reference) / span * 100;
  const uncertainty = point.uncertainty / span * 100;
  return error + uncertainty;
}

/** Formata datas ISO (YYYY-MM-DD) no padrão brasileiro sem deslocar o dia. */
export function formatDateLabel(value: string | null): string {
  return value
    ? new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(
        new Date(`${value}T12:00:00Z`),
      )
    : "—";
}
