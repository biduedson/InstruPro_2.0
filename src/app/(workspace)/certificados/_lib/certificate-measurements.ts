import type { Certificate, CertificatePoint } from "./certificate-data";
import { guardPercent } from "./certificate-data";

export type MeasurementRow = {
  reference: number;
  repetition?: number;
  ascending?: CertificatePoint;
  descending?: CertificatePoint;
};

export function getMeasurementRows(certificate: Certificate, phase: CertificatePoint["phase"]): MeasurementRow[] {
  const groups = new Map<string, MeasurementRow[]>();
  for (const point of certificate.points) {
    if (point.phase !== phase) continue;
    const key = JSON.stringify([point.reference, point.point_index ?? null, point.repetition ?? null]);
    const rows = groups.get(key) ?? [];
    const side = point.cycle === "Ascendente" ? "ascending" : "descending";
    const row = rows.find((candidate) => !candidate[side]);
    if (row) row[side] = point;
    else rows.push({ reference: point.reference, repetition: point.repetition, [side]: point });
    groups.set(key, rows);
  }
  return Array.from(groups.values()).flat().sort((a, b) => a.reference - b.reference || (a.repetition ?? 0) - (b.repetition ?? 0));
}

export function getHysteresis(row: MeasurementRow, span: number): number | null {
  if (!row.ascending || !row.descending || span <= 0) return null;
  return Math.abs(row.ascending.indicated - row.descending.indicated) * 100 / span;
}

export function getWorstReading(rows: MeasurementRow[], snapshot: Certificate["snapshot"]): number {
  return Math.max(0, ...rows.flatMap(({ ascending, descending }) =>
    [ascending, descending].flatMap((point) => point ? [guardPercent(point, snapshot)] : [])));
}
