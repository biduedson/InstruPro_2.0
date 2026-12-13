import { z } from "zod";
import { procedureSnapshotSchema } from "./procedure-choice";
import { referenceSnapshotSchema } from "./reference-snapshot";

export const calibrationReviewStateSchema = z.enum(["released", "pending_review", "pending_approval", "rejected"]);

export const calibrationRecordColumns =
  "id, instrument_id, certificate_number, execution_date, technician, company, client, standard, traceability, procedure, procedure_revision_id, procedure_snapshot, ambient_temperature, humidity, observations, snapshot, reference_certificate_id, reference_snapshot, points, result, max_error, created_at, review_state";

export const persistedCalibrationSchema = z.object({
  id: z.uuid(),
  instrument_id: z.uuid(),
  certificate_number: z.string(),
  execution_date: z.string(),
  technician: z.string(),
  company: z.string(),
  client: z.string(),
  standard: z.string(),
  traceability: z.string(),
  procedure: z.string(),
  procedure_revision_id: z.uuid().nullable(),
  procedure_snapshot: procedureSnapshotSchema.nullable(),
  ambient_temperature: z.string(),
  humidity: z.string(),
  observations: z.string(),
  snapshot: z.unknown(),
  reference_certificate_id: z.uuid().nullable(),
  reference_snapshot: referenceSnapshotSchema.nullable(),
  points: z.unknown(),
  result: z.string(),
  review_state: calibrationReviewStateSchema,
  max_error: z.number(),
  created_at: z.string(),
});

export type CalibrationRecord = z.infer<typeof persistedCalibrationSchema>;
