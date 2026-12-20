import { getGuardedErrorPercent } from "@/types/calibration";
import { automaticReadingOriginSchema } from "../../calibracoes/_lib/calibration-reading-origin";
import { z } from "zod";
import type { CalibrationRecord } from "@/app/_actions/calibration-actions";

export const certificatePointSchema = z.object({
  reference: z.number(),
  indicated: z.number(),
  uncertainty: z.number(),
  phase: z.enum(["As Found", "As Left"]),
  cycle: z.enum(["Ascendente", "Descendente"]),
  signal: z.number().nullable(),
  indication_origin: automaticReadingOriginSchema.optional().catch(undefined),
  point_index: z.number().int().positive().optional(),
  repetition: z.number().int().positive().optional(),
});

export const certificateSnapshotSchema = z.object({
  tag: z.string(), description: z.string(), manufacturer: z.string(), model: z.string(),
  serial_number: z.string(), location: z.string(), area: z.string(), variable: z.string(),
  range_min: z.number(), range_max: z.number(), unit: z.string(), output_signal: z.string(),
  tolerance: z.number(), frequency_months: z.number(), last_calibration: z.string().nullable(),
  next_calibration: z.string().nullable(), technician: z.string(), last_result: z.string().nullable(),
});

export type CertificatePoint = z.infer<typeof certificatePointSchema>;
export type CertificateSnapshot = z.infer<typeof certificateSnapshotSchema>;

export type Certificate = CalibrationRecord & {
  snapshot: CertificateSnapshot;
  points: CertificatePoint[];
};

export function parseCertificate(record: CalibrationRecord): Certificate | null {
  const snapshot = certificateSnapshotSchema.safeParse(record.snapshot);
  const points = z.array(certificatePointSchema).safeParse(record.points);
  return snapshot.success && points.success ? { ...record, snapshot: snapshot.data, points: points.data } : null;
}

export function guardPercent(point: CertificatePoint, snapshot: CertificateSnapshot): number {
  const span = snapshot.range_max - snapshot.range_min;
  return getGuardedErrorPercent(point, span);
}
