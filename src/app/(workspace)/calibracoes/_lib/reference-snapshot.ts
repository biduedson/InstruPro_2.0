import { z } from "zod";

export const referenceSnapshotSchema = z.object({
  standard_code: z.string(),
  standard_description: z.string(),
  manufacturer: z.string(),
  model: z.string(),
  serial_number: z.string(),
  certificate_number: z.string(),
  revision: z.number().int(),
  issuer: z.string(),
  issued_on: z.iso.date(),
  valid_until: z.iso.date(),
  quantity: z.string(),
  unit: z.string(),
  range_min: z.number(),
  range_max: z.number(),
  uncertainty: z.number(),
  scope: z.string(),
  results: z.string(),
  traceability: z.string(),
  document_url: z.string().nullable(),
  exception: z.object({
    reason: z.string(),
    authorized_by: z.uuid(),
    authorized_at: z.iso.datetime({ offset: true }),
  }).optional(),
});

export type ReferenceSnapshot = z.infer<typeof referenceSnapshotSchema>;
