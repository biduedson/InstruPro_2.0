import { z } from "zod";
import type { Instrument } from "@/types/calibration";

export const CALIBRATION_PHASES = ["As Found", "As Left"] as const;
export const CALIBRATION_CYCLES = ["Ascendente", "Descendente"] as const;

export const pointSchema = z.object({
  reference: z.number().finite(),
  indicated: z.number().finite(),
  uncertainty: z.number().finite().nonnegative(),
  phase: z.enum(CALIBRATION_PHASES),
  cycle: z.enum(CALIBRATION_CYCLES),
  signal: z.number().finite().nullable(),
});

const dateSchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Informe uma data válida.");

export const calibrationInputSchema = z.object({
  instrument_id: z.uuid(),
  execution_date: dateSchema,
  technician: z.string().trim().min(1, "Informe o profissional executante."),
  company: z.string().trim().min(1, "Informe a empresa executante."),
  client: z.string().trim().min(1, "Informe o cliente."),
  standard: z.string().trim().min(1, "Informe o padrão utilizado."),
  traceability: z.string().trim().min(1, "Informe a rastreabilidade."),
  procedure: z.string().trim().min(1, "Informe o procedimento."),
  ambient_temperature: z.string().trim(),
  humidity: z.string().trim(),
  observations: z.string().trim(),
  points: z.array(pointSchema).min(10).max(100),
});

export type CalibrationPoint = z.infer<typeof pointSchema>;
export type CalibrationInput = z.infer<typeof calibrationInputSchema>;
export type CalibrationDraftPoint = Omit<CalibrationPoint, "indicated" | "uncertainty"> & {
  indicated: number | null;
  uncertainty: number | null;
};

export function createCalibrationPoints(
  instrument: Instrument,
  phase: CalibrationPoint["phase"],
): CalibrationDraftPoint[] {
  return CALIBRATION_CYCLES.flatMap((cycle) =>
    [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({
      reference: instrument.range_min + (instrument.range_max - instrument.range_min) * fraction,
      indicated: null,
      uncertainty: null,
      phase,
      cycle,
      signal: null,
    })),
  );
}

export function evaluateCalibrationPreview(
  points: CalibrationPoint[],
  instrument: Instrument,
): { result: "Aprovado" | "Reprovado"; maxError: number } | null {
  const span = instrument.range_max - instrument.range_min;
  if (span <= 0 || points.length < 10) return null;

  for (const phase of [...new Set(points.map((point) => point.phase))]) {
    for (const cycle of CALIBRATION_CYCLES) {
      for (let index = 0; index <= 4; index += 1) {
        const reference = instrument.range_min + (span * index) / 4;
        const count = points.filter(
          (point) =>
            point.phase === phase &&
            point.cycle === cycle &&
            Math.abs(point.reference - reference) < 0.000001,
        ).length;
        if (count !== 1) return null;
      }
    }
  }

  if (points.some((point) => point.reference < instrument.range_min || point.reference > instrument.range_max)) {
    return null;
  }

  const finalPhase = points.some((point) => point.phase === "As Left") ? "As Left" : "As Found";
  const finalPoints = points.filter((point) => point.phase === finalPhase);
  const maxError = Math.max(
    ...finalPoints.map((point) =>
      (Math.abs(point.indicated - point.reference) + point.uncertainty) / span * 100,
    ),
  );

  if (!Number.isFinite(maxError)) return null;
  return { result: maxError <= instrument.tolerance ? "Aprovado" : "Reprovado", maxError };
}
