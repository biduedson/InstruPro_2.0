import { z } from "zod";
import { deviceReadingSchema } from "@/lib/device-bridge/reading";
import { CALIBRATION_CYCLES, CALIBRATION_PHASES } from "@/types/calibration";

const point = z.object({
  reference: z.number().finite(),
  phase: z.enum(CALIBRATION_PHASES),
  cycle: z.enum(CALIBRATION_CYCLES),
  point_index: z.number().int().positive().optional(),
  repetition: z.number().int().positive().optional(),
});

export const deviceReviewColumns = "id, execution_id, device_id, received_at, reading, suggested_point, status, reason, replay_count";

export const deviceReviewSchema = z.object({
  id: z.uuid(),
  execution_id: z.uuid(),
  device_id: z.string(),
  received_at: z.iso.datetime({ offset: true }),
  reading: deviceReadingSchema,
  suggested_point: point.nullable(),
  status: z.enum(["pending", "blocked", "confirmed", "rejected"]),
  reason: z.string().nullable(),
  replay_count: z.number().int().nonnegative(),
});

export const stageResultSchema = z.object({
  review: deviceReviewSchema,
  replayed: z.boolean(),
});

export const reviewDecisionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("confirm"), id: z.uuid() }),
  z.object({ action: z.literal("reject"), id: z.uuid(), reason: z.string().trim().min(1).max(500) }),
]);

export type DeviceReview = z.infer<typeof deviceReviewSchema>;
export type ReviewActionResult =
  | { status: "success"; review: DeviceReview; replayed: boolean }
  | { status: "error"; message: string };

const reasonLabels = new Map([
  ["role", "O rascunho recebe indicações. Esta captura tem outro papel."],
  ["unit", "A grandeza ou unidade não é compatível com o instrumento."],
  ["out_of_range", "A indicação está fora da faixa do instrumento."],
  ["resolution", "A indicação não corresponde à resolução do instrumento."],
  ["timestamp", "O horário da captura é inválido ou está adiantado."],
  ["delayed", "A leitura chegou atrasada. Faça uma nova captura."],
  ["unstable", "A captura foi marcada como instável."],
  ["duplicate", "A fonte marcou a captura como duplicada."],
  ["frozen", "O mesmo valor foi enviado com o mesmo horário do dispositivo."],
  ["invalid", "O simulador enviou um quadro inválido."],
  ["no_point", "O rascunho não tem um ponto disponível sem indicação."],
  ["draft_changed", "O rascunho mudou ou foi concluído. Faça uma nova captura."],
]);

export function formatReviewReason(review: DeviceReview): string {
  if (review.status === "rejected") return review.reason ?? "";
  return review.reason ? reasonLabels.get(review.reason) ?? "Leitura bloqueada." : "";
}
