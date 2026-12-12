import { z } from "zod";
import { CALIBRATION_CYCLES, CALIBRATION_PHASES } from "@/types/calibration";

export const MAX_PROCEDURE_READINGS = 100;

function unique(values: readonly unknown[]): boolean {
  return new Set(values).size === values.length;
}

const measurementPlanFields = z.object({
  points: z.array(z.number().finite().min(0).max(100)).min(1, "Informe ao menos um ponto.").refine(unique, "Informe pontos distintos."),
  cycles: z.array(z.enum(CALIBRATION_CYCLES)).min(1, "Selecione ao menos um sentido.").refine(unique),
  repetitions: z.number().int().min(1).max(MAX_PROCEDURE_READINGS),
  phases: z.array(z.enum(CALIBRATION_PHASES)).min(1, "Selecione ao menos uma fase.").refine(unique),
});

export type MeasurementPlan = z.infer<typeof measurementPlanFields>;
export const measurementPlanSchema = measurementPlanFields.refine(
  (plan) => countPlannedReadings(plan) <= MAX_PROCEDURE_READINGS,
  "A configuração pode gerar até 100 leituras.",
);

export const DEFAULT_MEASUREMENT_PLAN: MeasurementPlan = {
  points: [0, 25, 50, 75, 100],
  cycles: [...CALIBRATION_CYCLES],
  repetitions: 1,
  phases: ["As Found"],
};

const pointsInput = z.string().max(1500)
  .transform((value) => value.trim().split(/\s*(?:;|\r?\n)\s*/))
  .pipe(z.array(z.string().regex(/^\d+(?:[.,]\d+)?$/, "Separe os pontos com ponto e vírgula e use valores entre 0 e 100.")))
  .transform((points) => points.map((value) => Number(value.replace(",", "."))).sort((left, right) => left - right));

export const measurementPlanInputSchema = z.object({
  points: pointsInput,
  cycles: z.array(z.enum(CALIBRATION_CYCLES)),
  repetitions: z.string().regex(/^\d+$/, "Informe um número inteiro de repetições.").transform(Number),
  phases: z.array(z.enum(CALIBRATION_PHASES)),
}).pipe(measurementPlanSchema);

export function countPlannedReadings(plan: MeasurementPlan): number {
  return plan.points.length * plan.cycles.length * plan.repetitions * plan.phases.length;
}

const percentage = new Intl.NumberFormat("pt-BR", { useGrouping: false, maximumSignificantDigits: 17 });

export function formatProcedurePoints(points: readonly number[]): string {
  return points.map((point) => percentage.format(point)).join("; ");
}
