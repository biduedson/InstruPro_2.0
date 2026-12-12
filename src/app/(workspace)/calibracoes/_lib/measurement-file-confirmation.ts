import { z } from "zod";
import { automaticReadingOriginSchema } from "./calibration-reading-origin";
import { pointSchema } from "./calibration-schema";
import { executionDraftSchema } from "./execution-draft";

const target = pointSchema.pick({
  phase: true, cycle: true, reference: true, point_index: true, repetition: true,
}).strict();

export const measurementFileConfirmationSchema = z.strictObject({
  draftId: z.uuid(),
  expectedVersion: z.number().int().min(1).max(2147483647),
  id: z.uuid(),
  fileName: z.string().trim().min(1).max(255).regex(/\.(csv|xlsx)$/i),
  sheetName: z.string().trim().min(1).max(80).nullable(),
  unit: z.string().trim().min(1).max(32),
  readings: z.array(z.strictObject({
    position: z.number().int().min(0).max(99),
    line: z.number().int().min(2).max(9999999),
    target,
    indicated: pointSchema.shape.indicated,
    captured_at: automaticReadingOriginSchema.shape.captured_at,
  })).min(1).max(100),
});

export const measurementFileResultSchema = z.object({
  count: z.number().int().min(1).max(100),
  draft: executionDraftSchema.nullable(),
});

export type MeasurementFileConfirmation = z.infer<typeof measurementFileConfirmationSchema>;
