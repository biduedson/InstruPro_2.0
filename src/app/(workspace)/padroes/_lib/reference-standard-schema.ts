import { z } from "zod";
import { affectedCalibrationSchema } from "./reference-impact";
import { CALIBRATION_VARIABLES } from "@/types/calibration";

export const REFERENCE_STANDARD_STATUSES = ["Ativo", "Suspenso", "Inativo"] as const;

const requiredText = (max: number) => z.string().trim().min(1, "Preencha os campos obrigatórios.").max(max);
const optionalText = (max: number) => z.string().trim().max(max);
const decimal = z.preprocess(
  (value) => typeof value === "string" && value.trim() !== "" ? Number(value) : value,
  z.number({ error: "Informe um número válido." }).finite(),
);
const nonNegative = decimal.refine((value) => value >= 0, "A incerteza deve ser maior ou igual a zero.");
const coverage = z.object({
  quantity: z.enum(CALIBRATION_VARIABLES),
  unit: requiredText(32),
  range_min: decimal,
  range_max: decimal,
});
const validRange = (value: { range_min: number; range_max: number }) =>
  value.range_max > value.range_min;

export const standardInputSchema = coverage.extend({
  code: requiredText(80),
  description: requiredText(160),
  manufacturer: optionalText(120),
  model: optionalText(120),
  serial_number: optionalText(120),
  location: optionalText(160),
  status: z.enum(REFERENCE_STANDARD_STATUSES),
  resolution: z.preprocess((value) => value === "" ? null : value,
    decimal.refine((value) => value > 0, "A resolução deve ser maior que zero.").nullable()),
  uncertainty: z.preprocess((value) => value === "" ? null : value, nonNegative.nullable()),
}).refine(validRange, { error: "A faixa máxima deve ser maior que a mínima.", path: ["range_max"] });

export const certificateInputSchema = coverage.extend({
  issuer: requiredText(160),
  certificate_number: requiredText(120),
  revision: decimal.refine((value) => Number.isInteger(value) && value >= 1 && value <= 999, "Informe uma revisão de 1 a 999."),
  issued_on: z.iso.date(),
  valid_until: z.iso.date(),
  uncertainty: nonNegative,
  scope: requiredText(2000),
  results: optionalText(4000),
  traceability: requiredText(2000),
  document_url: z.preprocess((value) => value === "" ? null : value,
    z.url({ protocol: /^https$/ }).max(2048).nullable()),
}).refine(validRange, { error: "A faixa máxima deve ser maior que a mínima.", path: ["range_max"] })
  .refine((value) => value.valid_until >= value.issued_on, { error: "A validade deve ser igual ou posterior à emissão.", path: ["valid_until"] });

export const standardRowSchema = standardInputSchema.safeExtend({ id: z.uuid() });
export const certificateRowSchema = certificateInputSchema.safeExtend({
  id: z.uuid(),
  invalidation: z.object({
    invalidated_by: z.uuid(), invalidated_at: z.iso.datetime({ offset: true }), reason: z.string(),
  }).nullable().default(null),
  pdf: z.object({ certificate_id: z.uuid() }).nullable().default(null),
  affected_calibrations: z.array(affectedCalibrationSchema).default([]),
});
export type ReferenceStandard = z.infer<typeof standardRowSchema>;
export type ReferenceCertificate = z.infer<typeof certificateRowSchema>;
