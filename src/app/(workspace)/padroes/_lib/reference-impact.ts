import { z } from "zod";

export const REFERENCE_IMPACT_OUTCOMES = [
  "Em análise",
  "Sem impacto",
  "Recalibração necessária",
  "Retirada do certificado necessária",
] as const;

export const referenceImpactEventSchema = z.object({
  id: z.number().int().positive(),
  recorded_by: z.uuid(),
  recorded_at: z.iso.datetime({ offset: true }),
  outcome: z.enum(REFERENCE_IMPACT_OUTCOMES),
  responsible: z.string(),
  notes: z.string(),
  evidence_url: z.string().startsWith("https://").nullable(),
});

export const affectedCalibrationSchema = z.object({
  id: z.uuid(),
  certificate_number: z.string(),
  execution_date: z.iso.date(),
  result: z.string(),
  impact_events: z.array(referenceImpactEventSchema).default([]),
});

export const referenceImpactInputSchema = z.object({
  standardId: z.uuid(),
  certificateId: z.uuid(),
  calibrationId: z.uuid(),
  outcome: z.enum(REFERENCE_IMPACT_OUTCOMES),
  responsible: z.string().trim().min(1, "Informe o responsável pela análise.").max(120),
  notes: z.string().trim().min(10, "Descreva a tratativa em pelo menos 10 caracteres.").max(2000),
  evidenceUrl: z.string().trim().pipe(z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(2048)])),
});

export type AffectedCalibration = z.infer<typeof affectedCalibrationSchema>;
