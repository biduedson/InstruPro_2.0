import { z } from "zod";
import { INSTRUMENT_CRITICALITIES } from "@/types/calibration";
import { stateLabels, workOrderState } from "../../ordens-servico/_lib/work-order-schema";

export const REPORT_FILE_KEYS = [
  "inventario-instrumentos", "calibracoes-realizadas", "calibracoes-vencidas", "instrumentos-reprovados",
  "planejamento-calibracoes", "indicadores-mensais", "padroes-utilizados", "ordens-servico",
] as const;
type ReportKey = typeof REPORT_FILE_KEYS[number];
export const reportLabels: Record<ReportKey, string> = {
  "inventario-instrumentos": "Inventário de instrumentos",
  "calibracoes-realizadas": "Histórico de calibrações",
  "calibracoes-vencidas": "Calibrações vencidas",
  "instrumentos-reprovados": "Instrumentos reprovados",
  "planejamento-calibracoes": "Planejamento futuro",
  "indicadores-mensais": "Tendências e conformidade",
  "padroes-utilizados": "Padrões utilizados",
  "ordens-servico": "Ordens de serviço",
};

const date = z.union([z.iso.date().refine((value) => value >= "0001-01-01"), z.literal("")]).default("");
export const reportSelection = z.object({
  unidade: z.uuid().or(z.literal("")).default(""),
  relatorio: z.enum(REPORT_FILE_KEYS).catch("inventario-instrumentos"),
  de: date, ate: date,
  area: z.string().max(250).default(""),
  variavel: z.string().max(80).default(""),
  criticidade: z.enum(["", "sem", ...INSTRUMENT_CRITICALITIES]).default(""),
  resultado: z.enum(["", "Aprovado", "Reprovado"]).default(""),
  estado: workOrderState.or(z.literal("")).default(""),
  secao: z.coerce.number().int().min(1).max(25).catch(1),
  pagina: z.coerce.number().int().min(1).max(100000).catch(1),
}).refine(({ de, ate }) => !de || !ate || de <= ate);

export type ReportSelection = z.infer<typeof reportSelection>;

export function usesCalibrationHistory(report: ReportKey): boolean {
  return report === "calibracoes-realizadas" || report === "indicadores-mensais" || report === "padroes-utilizados";
}

export function describeReportSelection(values: ReportSelection, scopeLabel: string): string {
  const history = usesCalibrationHistory(values.relatorio);
  const dateLabel = history ? "Execução" : "Vencimento";
  return [
    scopeLabel, values.de && dateLabel + " de " + values.de, values.ate && dateLabel + " até " + values.ate,
    values.area && "Área: " + values.area, values.variavel && "Variável: " + values.variavel,
    values.criticidade && (values.criticidade === "sem" ? "Sem criticidade" : "Criticidade: " + values.criticidade),
    history && values.resultado && "Resultado: " + values.resultado,
    values.relatorio === "ordens-servico" && values.estado && "Estado: " + stateLabels[values.estado],
  ].filter(Boolean).join(" · ");
}

export function reportHref(selection: ReportSelection, section: number, page = 1): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...selection, secao: section, pagina: page })) {
    if (value && !((key === "secao" || key === "pagina") && value === 1)) search.set(key, String(value));
  }
  return "/relatorios?" + search;
}
