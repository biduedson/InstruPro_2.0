import { z } from "zod";
import { calibrationDraftPayloadSchema } from "./calibration-schema";

export const executionDraftIdentitySchema = z.object({
  id: z.uuid(),
  version: z.number().int().min(1).max(2147483647).nullable(),
});

export const executionDraftSummarySchema = executionDraftIdentitySchema.extend({
  instrument_id: z.uuid(),
  version: z.number().int().positive(),
  updated_at: z.iso.datetime({ offset: true }),
});

export const executionDraftSchema = executionDraftSummarySchema.extend({
  payload: calibrationDraftPayloadSchema,
  carried_personal_evidence: z.boolean().default(false),
});

export type ExecutionDraftIdentity = z.infer<typeof executionDraftIdentitySchema>;
export type ExecutionDraftSummary = z.infer<typeof executionDraftSummarySchema>;
export type ExecutionDraft = z.infer<typeof executionDraftSchema>;
