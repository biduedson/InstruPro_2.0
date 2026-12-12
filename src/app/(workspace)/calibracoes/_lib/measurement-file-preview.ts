import { z } from "zod";
import { CALIBRATION_CYCLES, CALIBRATION_PHASES } from "@/types/calibration";
import { parseTabularNumber, type TabularCell, type TabularSheet } from "@/lib/tabular-import";
import type { CalibrationDraftPoint } from "./calibration-schema";

const FIELDS = [
  { key: "phase", label: "Fase", aliases: [], required: true },
  { key: "cycle", label: "Sentido", aliases: ["Ciclo"], required: true },
  { key: "reference", label: "Referência", aliases: ["Valor de referência"], required: false },
  { key: "point_index", label: "Ponto", aliases: ["Número do ponto"], required: false },
  { key: "repetition", label: "Repetição", aliases: [], required: false },
  { key: "indicated", label: "Indicação", aliases: ["Leitura", "Valor indicado"], required: true },
  { key: "unit", label: "Unidade", aliases: [], required: true },
  { key: "captured_at", label: "Data e hora da captura", aliases: ["Data e hora", "Capturado em"], required: true },
] as const;

type Field = typeof FIELDS[number]["key"];
export type MeasurementMapping = Partial<Record<Field, number>>;
export const MEASUREMENT_OFFSETS = ["-02:00", "-03:00", "-04:00", "-05:00", "+00:00"] as const;
export type MeasurementOffset = typeof MEASUREMENT_OFFSETS[number];

const datetime = z.iso.datetime({ offset: true });
const READING_NUMBER = z.number().finite();
const POINT_NUMBER = z.number().int().min(1).max(100);
const readingSchema = z.object({
  phase: z.enum(CALIBRATION_PHASES),
  cycle: z.enum(CALIBRATION_CYCLES),
  reference: READING_NUMBER.nullable(),
  point_index: POINT_NUMBER.nullable(),
  repetition: POINT_NUMBER.nullable(),
  indicated: READING_NUMBER,
  unit: z.string().min(1).max(32),
  captured_at: datetime,
});
type Reading = z.infer<typeof readingSchema>;

type Entry = { line: number; issues: string[]; reading: Reading | null; index: number | null };
export type MeasurementFilePreview = { errors: string[]; rows: Entry[] };

function normalizedLabel(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function measurementColumns(points: CalibrationDraftPoint[]): { key: Field; label: string; required: boolean }[] {
  const indexed = points.some((point) => point.point_index !== undefined);
  return FIELDS.map(({ key, label, required }) => ({
    key,
    label,
    required: required || (indexed ? key === "point_index" || key === "repetition" : key === "reference"),
  }));
}

export function suggestMeasurementMapping(headers: string[]): MeasurementMapping {
  const normalized = headers.map(normalizedLabel);
  const mapping: MeasurementMapping = {};
  for (const { key, label, aliases } of FIELDS) {
    const names = [key, label, ...aliases].map(normalizedLabel);
    const matches = normalized.flatMap((header, index) => names.includes(header) ? [index] : []);
    if (matches.length === 1) mapping[key] = matches[0];
  }
  return mapping;
}

function timestamp(value: TabularCell, offset: MeasurementOffset): string | null {
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) return null;
    // Excel stores the displayed clock time without a time zone.
    return datetime.safeParse(value.toISOString().slice(0, -1) + offset).data ?? null;
  }
  if (typeof value !== "string") return null;
  if (datetime.safeParse(value).success) return value;
  const local = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}:\d{2}(?::\d{2})?)$/.exec(value);
  if (!local) return null;
  const time = local[4].length === 5 ? local[4] + ":00" : local[4];
  return datetime.safeParse(local[3] + "-" + local[2] + "-" + local[1] + "T" + time + offset).data ?? null;
}

function sameReference(actual: number, expected: number): boolean {
  return actual === expected || Math.abs(actual - expected) <=
    Number.EPSILON * Math.max(Math.abs(actual), Math.abs(expected)) * 8;
}

function readCell(sheetRow: TabularSheet["rows"][number], index: number | undefined): TabularCell {
  const cell = index === undefined ? null : sheetRow.cells[index] ?? null;
  return typeof cell === "string" ? cell.trim() || null : cell;
}

export function previewMeasurementFile(
  sheet: TabularSheet,
  mapping: MeasurementMapping,
  points: CalibrationDraftPoint[],
  expectedUnit: string,
  offset: MeasurementOffset,
): MeasurementFilePreview {
  const errors: string[] = [];
  const columns = measurementColumns(points);
  const used = new Set<number>();
  for (const { key, label, required } of columns) {
    const index = mapping[key];
    if (index === undefined) {
      if (required) errors.push("Selecione a coluna de " + label + ".");
    } else if (!Number.isInteger(index) || index < 0 || index >= sheet.headers.length) {
      errors.push("Coluna inválida para " + label + ".");
    } else if (used.has(index)) {
      errors.push("A coluna " + (index + 1) + " foi associada a mais de um campo.");
    } else {
      used.add(index);
    }
  }
  if (errors.length) return { errors, rows: [] };

  const rows = sheet.rows.map<Entry>((sheetRow) => {
    const issues: string[] = [];
    const line = sheetRow.line;
    if ((sheet.exactWidth && sheetRow.cells.length !== sheet.headers.length) ||
        sheetRow.cells.slice(sheet.headers.length).some((value) => value !== null && String(value).trim())) {
      issues.push("A linha tem colunas diferentes do cabeçalho.");
    }
    const input: Partial<Record<Field, unknown>> = {};
    for (const { key, label, required } of columns) {
      const index = mapping[key];
      const cell = readCell(sheetRow, index);
      if (index !== undefined && sheetRow.unsupported?.includes(index)) {
        issues.push(label + " — use um valor simples, sem fórmula ou erro de célula.");
        continue;
      }
      if (cell === null) {
        if (required) issues.push(label + " — informe um valor.");
        input[key] = null;
        continue;
      }
      if (key === "captured_at") input[key] = timestamp(cell, offset);
      else if (key === "phase" || key === "cycle") {
        const options = key === "phase" ? CALIBRATION_PHASES : CALIBRATION_CYCLES;
        input[key] = typeof cell === "string" ? options.find((option) => normalizedLabel(option) === normalizedLabel(cell)) : undefined;
      } else if (key === "unit") input[key] = cell;
      else {
        input[key] = parseTabularNumber(cell);
        if (input[key] === null) issues.push(label + " — informe um número sem separador de milhar.");
      }
    }

    const parsed = readingSchema.safeParse(input);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = FIELDS.find(({ key }) => key === issue.path[0]);
        if (field && !issues.some((message) => message.startsWith(field.label + " —"))) {
          issues.push(field.label + " — valor inválido.");
        }
      }
      return { line, issues, reading: null, index: null };
    }

    const reading = parsed.data;
    if (reading.unit !== expectedUnit.trim()) issues.push("Use a unidade do instrumento (" + expectedUnit + ").");
    if (issues.length) return { line, issues, reading, index: null };
    const matches = points.flatMap((point, index) =>
      point.phase === reading.phase && point.cycle === reading.cycle &&
      (point.point_index ?? null) === reading.point_index && (point.repetition ?? null) === reading.repetition &&
      (reading.reference === null || sameReference(reading.reference, point.reference)) ? [index] : [],
    );
    if (!matches.length) issues.push("O ponto não corresponde à grade deste rascunho.");
    if (matches.length > 1) issues.push("A linha corresponde a mais de um ponto da grade.");
    const index = matches.length === 1 ? matches[0] : null;
    if (index !== null && points[index].indicated !== null) issues.push("O ponto já tem indicação no rascunho.");
    return { line, issues, reading, index };
  });

  const countByPoint = new Map<number, number>();
  for (const row of rows) {
    if (row.index !== null) countByPoint.set(row.index, (countByPoint.get(row.index) ?? 0) + 1);
  }
  for (const row of rows) {
    if (row.index !== null && (countByPoint.get(row.index) ?? 0) > 1) {
      row.issues.push("O mesmo ponto aparece em mais de uma linha do arquivo.");
    }
  }

  return { errors, rows };
}
