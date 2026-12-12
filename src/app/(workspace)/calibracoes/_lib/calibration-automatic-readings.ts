import { z } from "zod";
import type { DeviceReading } from "@/lib/device-bridge/reading";
import type { Instrument } from "@/types/calibration";
import { automaticReadingOriginSchema, type AutomaticReadingOrigin } from "./calibration-reading-origin";
import { pointSchema, type CalibrationDraftPoint } from "./calibration-schema";

const readingSchema = pointSchema.pick({
  phase: true, cycle: true, reference: true, point_index: true, repetition: true, indicated: true,
}).extend({ captured_at: automaticReadingOriginSchema.shape.captured_at }).strict();

const batchSchema = z.object({
  unit: z.string().trim().min(1).max(32),
  source: automaticReadingOriginSchema.shape.source,
  readings: z.array(readingSchema).min(1).max(100),
}).strict();

export type AutomaticReadingMatch = {
  index: number;
  indicated: number;
  origin: AutomaticReadingOrigin;
};

type ReviewResult =
  | { status: "success"; matches: AutomaticReadingMatch[] }
  | { status: "error"; message: string };

export function reviewAutomaticReadings(raw: string, points: CalibrationDraftPoint[], unit: string): ReviewResult {
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    return { status: "error", message: "Cole um JSON válido com a unidade, a origem e as leituras." };
  }

  const parsed = batchSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "Confira o formato da captura, incluindo a data e a hora de cada leitura." };
  }
  if (parsed.data.unit !== unit.trim()) {
    return { status: "error", message: "A unidade das leituras precisa ser igual à unidade do instrumento." };
  }

  return matchIndications(parsed.data.readings, points, parsed.data.source);
}

type DraftTarget = {
  executionId: string;
  instrument: Pick<Instrument, "unit" | "variable">;
  points: CalibrationDraftPoint[];
};

export function reviewDeviceIndication(reading: DeviceReading, draft: DraftTarget): ReviewResult {
  if (reading.quality !== "valid" || reading.role !== "indication") {
    return { status: "error", message: "Somente indicações com qualidade válida podem ser revisadas neste formulário." };
  }
  const target = reading.target;
  if (!target || target.execution_id !== draft.executionId) {
    return { status: "error", message: "A leitura não está vinculada a esta execução." };
  }
  if (reading.quantity !== draft.instrument.variable || reading.normalized.unit !== draft.instrument.unit.trim()) {
    return { status: "error", message: "A grandeza e a unidade normalizada precisam corresponder ao instrumento." };
  }
  const origin = automaticReadingOriginSchema.safeParse({
    source: reading.device.id,
    captured_at: reading.device_at ?? reading.received_at,
  });
  if (!origin.success) {
    return { status: "error", message: "A origem da leitura não pôde ser registrada." };
  }

  return matchIndications([{
    phase: target.phase,
    cycle: target.cycle,
    point_index: target.point_index,
    repetition: target.point_index === undefined && target.repetition === 1 ? undefined : target.repetition,
    reference: target.reference,
    indicated: reading.normalized.value,
    captured_at: origin.data.captured_at,
  }], draft.points, origin.data.source);
}

function matchIndications(readings: z.infer<typeof readingSchema>[], points: CalibrationDraftPoint[], source: string): ReviewResult {
  const matches: AutomaticReadingMatch[] = [];
  const occupied = new Set<number>();
  for (const [position, reading] of readings.entries()) {
    const index = points.findIndex((point) =>
      point.phase === reading.phase && point.cycle === reading.cycle && point.reference === reading.reference
      && point.point_index === reading.point_index && point.repetition === reading.repetition,
    );
    if (index < 0 || occupied.has(index)) {
      return {
        status: "error",
        message: `A leitura ${position + 1} repete um ponto do lote ou não corresponde à grade desta execução.`,
      };
    }
    occupied.add(index);
    matches.push({
      index,
      indicated: reading.indicated,
      origin: { source, captured_at: reading.captured_at },
    });
  }
  return { status: "success", matches };
}
