import { automaticReadingOriginSchema, formatReadingOrigin } from "../../calibracoes/_lib/calibration-reading-origin";
import { z } from "zod";
import { getCalibrationStatus, getGuardedErrorPercent, type Instrument } from "@/types/calibration";
import type { CalibrationRecord } from "@/app/_actions/calibration-actions";

export type ReportCell = string | number | null;
export type ReportColumn = { label: string; kind?: "date" | "number"; width?: number };
export type ReportSection = {
  title: string;
  columns: ReportColumn[];
  rows: ReportCell[][];
  note?: string;
};
export type ReportPalette = Record<"ink" | "primary" | "paper" | "muted" | "line" | "success" | "danger" | "warning", string>;
export type ReportDefinition = {
  title: string;
  filename: string;
  description: string;
  filters?: string;
  summary: { label: string; value: ReportCell }[];
  sections: ReportSection[];
};

const pointSchema = z.object({
  reference: z.number(),
  indicated: z.number(),
  uncertainty: z.number(),
  phase: z.enum(["As Found", "As Left"]),
  cycle: z.enum(["Ascendente", "Descendente"]),
  signal: z.number().nullable(),
  indication_origin: automaticReadingOriginSchema.optional().catch(undefined),
  repetition: z.number().int().positive().optional(),
});

const snapshotSchema = z.object({
  id: z.string(), tag: z.string(), description: z.string(), manufacturer: z.string(),
  model: z.string(), serial_number: z.string(), location: z.string(), area: z.string(),
  criticality: z.string().nullable().optional(),
  variable: z.string(), range_min: z.number(), range_max: z.number(), unit: z.string(),
  output_signal: z.string(), tolerance: z.number(), frequency_months: z.number(),
  last_calibration: z.string().nullable(), next_calibration: z.string().nullable(),
  technician: z.string(), last_result: z.string().nullable(),
});

export type HistoricalCalibration = CalibrationRecord & {
  snapshot: z.infer<typeof snapshotSchema>;
  points: z.infer<typeof pointSchema>[];
};

export function readHistoricalCalibrations(records: CalibrationRecord[]): HistoricalCalibration[] {
  return records.flatMap((record) => {
    const snapshot = snapshotSchema.safeParse(record.snapshot);
    const points = z.array(pointSchema).safeParse(record.points);
    return snapshot.success && points.success ? [{ ...record, snapshot: snapshot.data, points: points.data }] : [];
  });
}

const cols = (...labels: string[]): ReportColumn[] => labels.map((label) => ({ label }));
const dateCol = (label: string): ReportColumn => ({ label, kind: "date" });
const numberCol = (label: string): ReportColumn => ({ label, kind: "number" });

export function displayReportCell(value: ReportCell, column?: ReportColumn): string {
  if (value === null || value === "") return "—";
  if (column?.kind === "date" && typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value.split("-").reverse().join("/");
  }
  return typeof value === "number"
    ? new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 }).format(value)
    : value;
}

function statusSummary(instruments: Instrument[], today: string) {  return [
    { label: "Instrumentos", value: instruments.length },
    { label: "Em dia", value: instruments.filter((item) => getCalibrationStatus(item, today) === "Em dia").length },
    { label: "A vencer", value: instruments.filter((item) => getCalibrationStatus(item, today) === "Próximo do vencimento").length },
    { label: "Vencidos", value: instruments.filter((item) => getCalibrationStatus(item, today) === "Vencido").length },
    { label: "Reprovados", value: instruments.filter((item) => getCalibrationStatus(item, today) === "Reprovado").length },
  ];
}

function inventorySections(instruments: Instrument[], today: string): ReportSection[] {
  return [
    {
      title: "Identificação e validade",
      columns: [...cols("TAG", "Descrição", "Área / localização", "Variável"), dateCol("Última calibração"), dateCol("Próxima calibração"), ...cols("Responsável", "Situação metrológica", "Estado operacional")],
      rows: instruments.map((item) => [item.tag, item.description, [item.area, item.location].filter(Boolean).join(" / "), item.variable, item.last_calibration, item.next_calibration, item.technician, getCalibrationStatus(item, today), item.operational_status]),
    },
    {
      title: "Especificações técnicas",
      columns: [...cols("TAG", "Fabricante", "Modelo", "Série"), numberCol("Faixa mínima"), numberCol("Faixa máxima"), ...cols("Unidade", "Sinal"), numberCol("Tolerância (% span)"), numberCol("Periodicidade (meses)")],
      rows: instruments.map((item) => [item.tag, item.manufacturer, item.model, item.serial_number, item.range_min, item.range_max, item.unit, item.output_signal, item.tolerance, item.frequency_months]),
      note: "Dados mestres atuais. Cada calibração mantém seu snapshot técnico histórico.",
    },
  ];
}

function calibrationSections(records: HistoricalCalibration[]): ReportSection[] {
  return [
    {
      title: "Execuções e resultados",
      columns: [...cols("Certificado", "TAG", "Variável"), dateCol("Data de execução"), ...cols("Executante", "Empresa", "Cliente", "Resultado"), numberCol("Erro máximo + U (% span)")],
      rows: records.map((record) => [record.certificate_number, record.snapshot.tag, record.snapshot.variable, record.execution_date, record.technician, record.company, record.client, record.result, record.max_error]),
      note: "A decisão final é aquela persistida pelo trigger do banco; As Left, quando existente, é a fase decisória.",
    },
    {
      title: "Rastreabilidade e condições",
      columns: cols("Certificado", "Padrão", "Referência vinculada", "Rastreabilidade", "Procedimento", "Temperatura", "Umidade", "Observações"),
      rows: records.map((record) => [record.certificate_number, record.standard, record.reference_snapshot ? record.reference_snapshot.certificate_number + " / " + record.reference_snapshot.revision : null, record.traceability, record.procedure, record.ambient_temperature, record.humidity, record.observations]),
    },
    {
      title: "Dados técnicos históricos",
      columns: [...cols("Certificado", "TAG", "Fabricante / modelo", "Série"), numberCol("Faixa mínima"), numberCol("Faixa máxima"), ...cols("Unidade", "Sinal"), numberCol("Tolerância (% span)")],
      rows: records.map((record) => [record.certificate_number, record.snapshot.tag, `${record.snapshot.manufacturer} / ${record.snapshot.model}`, record.snapshot.serial_number, record.snapshot.range_min, record.snapshot.range_max, record.snapshot.unit, record.snapshot.output_signal, record.snapshot.tolerance]),
      note: "Snapshots independentes do cadastro atual; mudanças posteriores não alteram as decisões históricas.",
    },
    {
      title: "Medições detalhadas",
      columns: [...cols("Certificado", "Fase", "Ciclo", "Unidade"), numberCol("Referência"), numberCol("Indicação"), numberCol("Erro"), numberCol("Incerteza U"), numberCol("|erro| + U (% span)"), numberCol("Sinal (mA)"), { label: "Origem da indicação", width: 36 }],
      rows: records.flatMap((record) => record.points.map((point) => {
        const span = record.snapshot.range_max - record.snapshot.range_min;
        const error = point.indicated - point.reference;
        const guard = getGuardedErrorPercent(point, span);
        const cycle = point.repetition === undefined ? point.cycle : `${point.cycle} · rep. ${point.repetition}`;
        return [record.certificate_number, point.phase, cycle, record.snapshot.unit, point.reference, point.indicated, error, point.uncertainty, guard, point.signal, formatReadingOrigin(point.indication_origin)];
      })),
      note: "Erro e índice de avaliação calculados com a faixa histórica. U está na unidade de medição.",
    },
  ];
}

export function buildMonthlyPlanningReport(instruments: Instrument[], month: string, today: string): ReportDefinition {
  return {
    title: "Calendário de calibrações",
    filename: "planejamento-calibracoes",
    description: "Vencimentos previstos dos instrumentos no mês selecionado.",
    filters: "Mês: " + month,
    summary: statusSummary(instruments, today),
    sections: inventorySections(instruments, today),
  };
}

export function buildReportDefinitions(instruments: Instrument[], sourceRecords: CalibrationRecord[], today: string): ReportDefinition[] {
  return buildReportDefinitionsFromHistory(instruments, readHistoricalCalibrations(sourceRecords), today);
}

export function buildReportDefinitionsFromHistory(instruments: Instrument[], records: HistoricalCalibration[], today: string): ReportDefinition[] {
  const calibrationSummary = [
    { label: "Execuções", value: records.length },
    { label: "Aprovadas", value: records.filter((item) => item.result === "Aprovado").length },
    { label: "Reprovadas", value: records.filter((item) => item.result === "Reprovado").length },
    { label: "Medições", value: records.reduce((total, item) => total + item.points.length, 0) },
  ];
  const months = [...new Set(records.map((item) => item.execution_date.slice(0, 7)))].sort();
  const monthly: ReportSection = {
    title: "Consolidação mensal",
    columns: [...cols("Mês (AAAA-MM)"), numberCol("Realizadas"), numberCol("Aprovadas"), numberCol("Reprovadas"), numberCol("Aprovação (%)")],
    rows: months.map((month) => {
      const executions = records.filter((item) => item.execution_date.startsWith(month));
      const approved = executions.filter((item) => item.result === "Aprovado").length;
      return [month, executions.length, approved, executions.length - approved, executions.length ? approved / executions.length * 100 : 0];
    }),
  };
  const inventorySummary = statusSummary(instruments, today);
  const allInventory = inventorySections(instruments, today);
  const allCalibrationSections = calibrationSections(records);
  const expired = instruments.filter((item) => item.next_calibration && item.next_calibration < today);
  const rejected = instruments.filter((item) => item.last_result === "Reprovado");
  const future = instruments.filter((item) => item.next_calibration && item.next_calibration >= today).sort((left, right) => (left.next_calibration ?? "").localeCompare(right.next_calibration ?? ""));
  const definitions: ReportDefinition[] = [
    { title: "Inventário de instrumentos", filename: "inventario-instrumentos", description: "Cadastro técnico, faixas, tolerâncias e validade do inventário.", summary: inventorySummary, sections: allInventory },
    { title: "Calibrações realizadas", filename: "calibracoes-realizadas", description: "Execuções, decisão, rastreabilidade, snapshots e medições detalhadas.", summary: calibrationSummary, sections: allCalibrationSections },
    { title: "Calibrações vencidas", filename: "calibracoes-vencidas", description: "Instrumentos com vencimento anterior à data de referência.", filters: `Vencimento anterior a ${today}`, summary: statusSummary(expired, today), sections: inventorySections(expired, today) },
    { title: "Instrumentos reprovados", filename: "instrumentos-reprovados", description: "Instrumentos cujo último resultado de calibração foi reprovado.", filters: "Último resultado: Reprovado", summary: statusSummary(rejected, today), sections: inventorySections(rejected, today) },
    { title: "Planejamento futuro", filename: "planejamento-calibracoes", description: "Próximas calibrações em ordem de vencimento.", filters: `Vencimento em ${today} ou posterior`, summary: statusSummary(future, today), sections: inventorySections(future, today) },
    { title: "Indicadores mensais", filename: "indicadores-mensais", description: "Volume de execuções e distribuição de resultados por mês.", summary: [{ label: "Meses", value: months.length }, { label: "Execuções", value: records.length }], sections: [monthly] },
  ];
  return definitions;
}
