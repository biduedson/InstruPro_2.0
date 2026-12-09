import { z } from "zod";
import type { CalibrationRecord } from "@/app/_actions/calibration-actions";

export const certificatePointSchema = z.object({
  reference: z.number(),
  indicated: z.number(),
  uncertainty: z.number(),
  phase: z.enum(["As Found", "As Left"]),
  cycle: z.enum(["Ascendente", "Descendente"]),
  signal: z.number().nullable(),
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

export type CurvePoint = { reference: number; ascending: number; descending: number };

export function buildCurve(certificate: Certificate): { phase: CertificatePoint["phase"]; curve: CurvePoint[] } {
  const phase: CertificatePoint["phase"] = certificate.points.some((point) => point.phase === "As Left")
    ? "As Left"
    : "As Found";
  const span = certificate.snapshot.range_max - certificate.snapshot.range_min;
  const percent = (point: CertificatePoint) =>
    point.indicated === null ? 0 : ((point.indicated - point.reference) / span) * 100;
  const ascending = certificate.points
    .filter((point) => point.phase === phase && point.cycle === "Ascendente")
    .sort((left, right) => left.reference - right.reference);
  const curve: CurvePoint[] = ascending.map((point) => {
    const descending = certificate.points.find(
      (candidate) =>
        candidate.phase === phase &&
        candidate.cycle === "Descendente" &&
        Math.abs(candidate.reference - point.reference) < 0.000001,
    );
    return {
      reference: point.reference,
      ascending: percent(point),
      descending: descending ? percent(descending) : 0,
    };
  });
  return { phase, curve };
}

export function guardPercent(point: CertificatePoint, snapshot: CertificateSnapshot): number {
  const span = snapshot.range_max - snapshot.range_min;
  return ((Math.abs(point.indicated - point.reference) + point.uncertainty) / span) * 100;
}
