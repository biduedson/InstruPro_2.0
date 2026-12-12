import { z } from "zod";
import { CALIBRATION_VARIABLES } from "@/types/calibration";
import { measurementPlanSchema } from "./measurement-plan";
import { uncertaintyBudgetSchema } from "./uncertainty-budget";

export const createProcedureSchema = z.object({
  code: z.string().trim().min(1, "Informe o código do procedimento.").max(80),
  title: z.string().trim().min(1, "Informe o título.").max(160),
});

const draftLimit = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  return value.trim() === "" ? null : Number(value);
}, z.number({ error: "Informe um limite válido." }).finite().nullable());

export const saveProcedureDraftSchema = createProcedureSchema.pick({ title: true }).extend({
  quantity: z.union([z.enum(CALIBRATION_VARIABLES), z.literal("").transform(() => null)]),
  unit: z.string().trim().max(32),
  range_min: draftLimit,
  range_max: draftLimit,
  method: z.string().trim().max(4000),
  acceptance_criteria: z.string().trim().max(4000),
  responsible: z.string().trim().max(160),
}).refine((value) => value.range_min === null || value.range_max === null || value.range_min < value.range_max, {
  path: ["range_max"],
  error: "A faixa máxima deve ser maior que a mínima.",
});

const revisionSummary = z.object({ revision: z.number().int().positive(), title: z.string(), published_at: z.iso.datetime({ offset: true }).nullable() });
export const procedureSummarySchema = z.object({
  id: z.uuid(), code: z.string(), revisions: z.array(revisionSummary),
});

export const procedureRevisionSchema = revisionSummary.extend({
  id: z.uuid(),
  quantity: z.enum(CALIBRATION_VARIABLES).nullable(),
  unit: z.string(),
  range_min: z.number().nullable(),
  range_max: z.number().nullable(),
  method: z.string(),
  acceptance_criteria: z.string(),
  responsible: z.string(),
  created_by: z.uuid(),
  updated_at: z.iso.datetime({ offset: true }),
  published_by: z.uuid().nullable(),
  measurement_plan: measurementPlanSchema.nullable(),
  uncertainty_budget: uncertaintyBudgetSchema.nullable(),
});
export const procedureSchema = procedureSummarySchema.extend({ revisions: z.array(procedureRevisionSchema) });

export type ProcedureSummary = z.infer<typeof procedureSummarySchema>;
export type CalibrationProcedure = z.infer<typeof procedureSchema>;
export type ProcedureRevision = z.infer<typeof procedureRevisionSchema>;
