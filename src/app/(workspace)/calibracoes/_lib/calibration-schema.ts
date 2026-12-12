import { z } from "zod";
import { CALIBRATION_CYCLES, CALIBRATION_PHASES, getGuardedErrorPercent, type Instrument } from "@/types/calibration";
import { automaticReadingOriginSchema } from "./calibration-reading-origin";
import type { MeasurementPlan } from "../../procedimentos/_lib/measurement-plan";

export const pointSchema = z.object({
  reference: z.number().finite(),
  indicated: z.number().finite(),
  uncertainty: z.number().finite().nonnegative(),
  phase: z.enum(CALIBRATION_PHASES),
  cycle: z.enum(CALIBRATION_CYCLES),
  signal: z.number().finite().nullable(),
  indication_origin: automaticReadingOriginSchema.optional(),
  point_index: z.number().int().min(1).max(100).optional(),
  repetition: z.number().int().min(1).max(100).optional(),
});

const dateSchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Informe uma data válida.");

const calibrationMetadataSchema = z.object({
  execution_date: dateSchema.or(z.literal("")),
  technician: z.string().trim(),
  company: z.string().trim(),
  client: z.string().trim(),
  standard: z.string().trim().default(""),
  traceability: z.string().trim().default(""),
  procedure: z.string().trim().default(""),
  ambient_temperature: z.string().trim(),
  humidity: z.string().trim(),
  observations: z.string().trim(),
});

const executionLinks = {
  instrument_id: z.uuid(),
  workspace_unit_id: z.uuid().optional(),
  reference_certificate_id: z.uuid().optional(),
  procedure_revision_id: z.uuid().optional(),
};

const draftPointSchema = pointSchema.extend({
  indicated: pointSchema.shape.indicated.nullable(),
  uncertainty: pointSchema.shape.uncertainty.nullable(),
});

export const calibrationDraftPayloadSchema = calibrationMetadataSchema.extend({
  ...executionLinks,
  reference_exception_reason: z.string().trim().max(1000).optional(),
  points: z.array(draftPointSchema).min(1).max(100),
});

export const calibrationInputSchema = calibrationMetadataSchema.extend({
  ...executionLinks,
  execution_date: dateSchema,
  technician: calibrationMetadataSchema.shape.technician.min(1, "Informe o profissional executante."),
  company: calibrationMetadataSchema.shape.company.min(1, "Informe a empresa executante."),
  client: calibrationMetadataSchema.shape.client.min(1, "Informe o cliente."),
  reference_exception_reason: z.string().trim().min(10, "Descreva a exceção em pelo menos 10 caracteres.").max(1000).optional(),
  points: z.array(pointSchema).min(1).max(100),
}).superRefine((value, context) => {
  if (value.procedure_revision_id) {
    if (value.points.some((point) => point.point_index === undefined || point.repetition === undefined)) {
      context.addIssue({ code: "custom", path: ["points"], message: "Cada leitura precisa de ponto e repetição da revisão." });
    }
  } else {
    if (!value.procedure) context.addIssue({ code: "custom", path: ["procedure"], message: "Informe o procedimento." });
    if (value.points.length < 10) {
      context.addIssue({ code: "custom", path: ["points"], message: "Informe os cinco pontos de cada ciclo." });
    }
  }
  if (value.reference_certificate_id) return;
  if (!value.standard) {
    context.addIssue({ code: "custom", path: ["standard"], message: "Informe o padrão utilizado." });
  }
  if (!value.traceability) {
    context.addIssue({ code: "custom", path: ["traceability"], message: "Informe a rastreabilidade." });
  }
});

export type CalibrationPoint = z.infer<typeof pointSchema>;
export type CalibrationInput = z.infer<typeof calibrationInputSchema>;
export type CalibrationMetadata = z.infer<typeof calibrationMetadataSchema>;
export type CalibrationDraftPoint = z.infer<typeof draftPointSchema>;
export type CalibrationDraftPayload = z.infer<typeof calibrationDraftPayloadSchema>;

export function getCalibrationMetadata(payload: CalibrationDraftPayload): CalibrationMetadata {
  return calibrationMetadataSchema.parse(payload);
}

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

export function createProcedureCalibrationPoints(
  instrument: Instrument,
  plan: MeasurementPlan,
): CalibrationDraftPoint[] {
  const span = instrument.range_max - instrument.range_min;
  return plan.phases.flatMap((phase) => plan.cycles.flatMap((cycle) =>
    plan.points.flatMap((percent, index) => Array.from({ length: plan.repetitions }, (_, repetitionIndex) => ({
      reference: percent === 100 ? instrument.range_max : instrument.range_min + span * (percent / 100),
      indicated: null,
      uncertainty: null,
      phase,
      cycle,
      point_index: index + 1,
      repetition: repetitionIndex + 1,
      signal: null,
    }))),
  ));
}

function measurementKey(point: CalibrationDraftPoint): string {
  return `${point.phase}:${point.cycle}:${point.point_index}:${point.repetition}`;
}

function hasProcedureGrid(points: CalibrationPoint[], instrument: Instrument, plan: MeasurementPlan): boolean {
  const expected = createProcedureCalibrationPoints(instrument, plan);
  const actual = new Map(points.map((point) => [measurementKey(point), point.reference]));
  return points.length === expected.length && expected.every((point) => actual.get(measurementKey(point)) === point.reference);
}

function hasLegacyGrid(points: CalibrationPoint[], instrument: Instrument, span: number): boolean {
  if (points.length < 10) return false;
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
        if (count !== 1) return false;
      }
    }
  }

  return true;
}

export function evaluateCalibrationPreview(
  points: CalibrationPoint[],
  instrument: Instrument,
  plan?: MeasurementPlan,
): { result: "Aprovado" | "Reprovado"; maxError: number } | null {
  const span = instrument.range_max - instrument.range_min;
  if (span <= 0 || !(plan ? hasProcedureGrid(points, instrument, plan) : hasLegacyGrid(points, instrument, span))) return null;

  if (points.some((point) => point.reference < instrument.range_min || point.reference > instrument.range_max)) {
    return null;
  }

  const finalPhase = points.some((point) => point.phase === "As Left") ? "As Left" : "As Found";
  const finalPoints = points.filter((point) => point.phase === finalPhase);
  const maxError = Math.max(
    ...finalPoints.map((point) => getGuardedErrorPercent(point, span)),
  );

  if (!Number.isFinite(maxError)) return null;
  return { result: maxError <= instrument.tolerance ? "Aprovado" : "Reprovado", maxError };
}
