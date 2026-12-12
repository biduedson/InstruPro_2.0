import { INSTRUMENT_CRITICALITIES, INSTRUMENT_OPERATIONAL_STATUSES } from "@/types/calibration";
import { INSTRUMENT_VARIABLES, instrumentInputSchema, type InstrumentInput } from "../../_lib/instrument-schema";
import { parseTabularNumber, type TabularCell, type TabularSheet } from "@/lib/tabular-import";

export const INVENTORY_FIELDS = {
  tag: { label: "Tag", required: true },
  description: { label: "Descrição", required: true },
  area: { label: "Área", required: true },
  variable: { label: "Grandeza", required: true, aliases: ["Variável"] },
  unit: { label: "Unidade", required: true },
  range_min: { label: "Faixa mínima", required: true, kind: "number" },
  range_max: { label: "Faixa máxima", required: true, kind: "number" },
  tolerance: { label: "Tolerância (%)", required: true, kind: "number", aliases: ["Tolerância"] },
  frequency_months: { label: "Frequência (meses)", required: true, kind: "number", aliases: ["Frequência"] },
  manufacturer: { label: "Fabricante" },
  model: { label: "Modelo" },
  serial_number: { label: "Número de série", aliases: ["Série"] },
  location: { label: "Localização" },
  output_signal: { label: "Sinal de saída" },
  technician: { label: "Técnico de calibração", aliases: ["Técnico"] },
  kks: { label: "KKS" },
  plant: { label: "Planta" },
  resolution: { label: "Resolução", kind: "number" },
  criticality: { label: "Criticidade", options: INSTRUMENT_CRITICALITIES },
  responsible: { label: "Responsável pelo instrumento", aliases: ["Responsável"] },
  operational_status: { label: "Estado operacional", options: INSTRUMENT_OPERATIONAL_STATUSES },
  last_calibration: { label: "Última calibração", kind: "date" },
  next_calibration: { label: "Próxima calibração", kind: "date" },
} satisfies Record<keyof InstrumentInput, FieldDefinition>;

type FieldDefinition = {
  label: string;
  required?: boolean;
  kind?: "number" | "date";
  aliases?: readonly string[];
  options?: readonly string[];
};

export type InventoryField = keyof typeof INVENTORY_FIELDS;
export type ColumnMapping = Partial<Record<InventoryField, number>>;
export const FIELD_KEYS = Object.keys(INVENTORY_FIELDS).filter(isInventoryField);
export const INVENTORY_COLUMNS = FIELD_KEYS.map((key) => {
  const field: FieldDefinition = INVENTORY_FIELDS[key];
  return { key, label: field.label, required: Boolean(field.required) };
});

export type PreviewRow = {
  line: number;
  tag: string;
  source: Partial<Record<InventoryField, TabularCell>>;
} & (
  | { status: "valid"; instrument: InstrumentInput }
  | { status: "invalid"; errors: string[] }
);

function isInventoryField(key: string): key is InventoryField {
  return Object.hasOwn(INVENTORY_FIELDS, key);
}

function labelKey(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function suggestInventoryMapping(headers: string[]): ColumnMapping {
  const result: ColumnMapping = {};
  const labels = headers.map(labelKey);
  for (const key of FIELD_KEYS) {
    const field: FieldDefinition = INVENTORY_FIELDS[key];
    const candidates = [key, field.label, ...field.aliases ?? []].map(labelKey);
    const matches = labels.flatMap((label, index) => candidates.includes(label) ? [index] : []);
    if (matches.length === 1) result[key] = matches[0];
  }
  return result;
}

function parseDate(value: TabularCell): string | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : null;
  if (typeof value !== "string") return null;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  const iso = br ? [br[3], br[2], br[1]].join("-") : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith("0000")) return null;
  const date = new Date(iso + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

type Preview = { errors: string[]; rows: PreviewRow[] };

export function previewInventory(sheet: TabularSheet, mapping: ColumnMapping, existingTags: string[]): Preview {
  const errors: string[] = [];
  const used = new Set<number>();
  for (const key of FIELD_KEYS) {
    const field: FieldDefinition = INVENTORY_FIELDS[key];
    const index = mapping[key];
    if (index === undefined) {
      if (field.required) errors.push("Selecione a coluna de " + field.label + ".");
    } else if (!Number.isInteger(index) || index < 0 || index >= sheet.headers.length) {
      errors.push("Coluna inválida para " + field.label + ".");
    } else if (used.has(index)) {
      errors.push("A coluna " + (index + 1) + " está associada a mais de um campo.");
    } else {
      used.add(index);
    }
  }
  if (errors.length) return { errors, rows: [] };

  const registered = new Set(existingTags);
  const counts = new Map<string, number>();
  const tagColumn = mapping.tag ?? -1;
  for (const row of sheet.rows) {
    const tag = String(row.cells[tagColumn] ?? "").trim();
    if (tag) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }

  const rows = sheet.rows.map<PreviewRow>((row) => {
    const input: Record<string, unknown> = {};
    const source: PreviewRow["source"] = {};
    const issues: string[] = [];
    const invalidFields = new Set<InventoryField>();
    if ((sheet.exactWidth && row.cells.length !== sheet.headers.length) ||
        row.cells.slice(sheet.headers.length).some((value) => value !== null && String(value).trim())) {
      issues.push("A linha tem colunas diferentes do cabeçalho.");
    }

    for (const key of FIELD_KEYS) {
      const index = mapping[key];
      if (index === undefined) continue;
      const field: FieldDefinition = INVENTORY_FIELDS[key];
      const cell = row.cells[index] ?? null;
      const value = typeof cell === "string" ? cell.trim() : cell;
      source[key] = cell;
      let message = "";

      if (row.unsupported?.includes(index)) {
        message = "use um valor simples, sem fórmula ou erro de célula";
      } else if (value === null || value === "") {
        if (field.required) message = "informe um valor";
      } else if (field.kind === "number" || field.kind === "date") {
        const parsed = field.kind === "number" ? parseTabularNumber(value) : parseDate(value);
        if (parsed === null) message = field.kind === "number" ? "use um número sem separador de milhar" : "use uma data válida";
        else input[key] = parsed;
      } else if (value instanceof Date) {
        message = "use texto";
      } else {
        const text = String(value);
        const options = key === "variable" ? INSTRUMENT_VARIABLES : field.options;
        if (!options) input[key] = text;
        else {
          const option = options.find((allowed) => labelKey(allowed) === labelKey(text));
          if (option) input[key] = option;
          else message = "use " + options.join(", ");
        }
      }

      if (message) {
        invalidFields.add(key);
        issues.push(field.label + " — " + message + ".");
      }
    }

    const tag = typeof input.tag === "string" ? input.tag : "";
    if (registered.has(tag)) issues.push("A tag já está cadastrada no inventário.");
    if ((counts.get(tag) ?? 0) > 1) issues.push("A tag se repete neste arquivo.");

    const parsed = instrumentInputSchema.safeParse(input);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        if (!isInventoryField(key) || invalidFields.has(key)) continue;
        const message = issue.code === "custom" || issue.message.startsWith("A ") || issue.message.startsWith("Informe ")
          ? issue.message : "valor fora do limite permitido.";
        issues.push(INVENTORY_FIELDS[key].label + " — " + message);
      }
    }
    const sample = { line: row.line, tag, source };
    return parsed.success && !issues.length
      ? { ...sample, status: "valid", instrument: parsed.data }
      : { ...sample, status: "invalid", errors: issues.length ? issues : ["Dados inválidos."] };
  });

  return { errors, rows };
}
