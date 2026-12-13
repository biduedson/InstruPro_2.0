import { getCalibrationStatus, type Instrument } from "@/types/calibration";
import type { CalibrationRecord } from "../../calibracoes/_lib/calibration-record";
import { priorityLabels, stateLabels, type ReportWorkOrder } from "../../ordens-servico/_lib/work-order-schema";
import { buildReportDefinitionsFromHistory, readHistoricalCalibrations, type HistoricalCalibration, type ReportDefinition } from "./report-model";
import { describeReportSelection, reportLabels, usesCalibrationHistory, type ReportSelection } from "./report-selection";

type Asset = Pick<Instrument, "area" | "variable"> & { criticality?: string | null };

function matchesAsset(item: Asset, selected: ReportSelection): boolean {
  return (!selected.area || item.area === selected.area) && (!selected.variavel || item.variable === selected.variavel)
    && (!selected.criticidade || (item.criticality ?? "sem") === selected.criticidade);
}

function inPeriod(day: string | null, selected: ReportSelection): boolean {
  if (!selected.de && !selected.ate) return true;
  return !!day && (!selected.de || day >= selected.de) && (!selected.ate || day <= selected.ate);
}

function standardsReport(records: HistoricalCalibration[]): ReportDefinition {
  const referenced = records.flatMap((entry) => entry.reference_snapshot
    ? [{ certificate: entry.certificate_number, executionDate: entry.execution_date, snapshot: entry.reference_snapshot }] : []);
  return {
    title: reportLabels["padroes-utilizados"], filename: "padroes-utilizados",
    description: "Referências preservadas no momento da execução da calibração.",
    summary: [{ label: "Execuções", value: records.length }, { label: "Com referência vinculada", value: referenced.length },
      { label: "Com referência manual", value: records.length - referenced.length }],
    sections: [{
      title: "Referências nas execuções",
      columns: [
        { label: "Certificado da calibração" }, { label: "Execução", kind: "date" }, { label: "Padrão" },
        { label: "Certificado de referência" }, { label: "Revisão", kind: "number" }, { label: "Emissor" },
        { label: "Válido até", kind: "date" }, { label: "Incerteza U", kind: "number" }, { label: "Unidade" },
        { label: "Rastreabilidade" }, { label: "Exceção de validade" },
      ],
      rows: referenced.map(({ certificate, executionDate, snapshot }) => [certificate, executionDate,
        snapshot.standard_code, snapshot.certificate_number, snapshot.revision, snapshot.issuer,
        snapshot.valid_until, snapshot.uncertainty, snapshot.unit, snapshot.traceability, snapshot.exception?.reason ?? null]),
    }, {
      title: "Referências manuais",
      columns: [{ label: "Certificado da calibração" }, { label: "Execução", kind: "date" },
        { label: "Padrão informado" }, { label: "Rastreabilidade informada" }],
      rows: records.filter((entry) => !entry.reference_snapshot).map((entry) =>
        [entry.certificate_number, entry.execution_date, entry.standard, entry.traceability]),
    }],
  };
}

function ordersReport(orders: ReportWorkOrder[], today: string): ReportDefinition {
  return {
    title: reportLabels["ordens-servico"], filename: "ordens-servico",
    description: "Solicitações, executores, prazos e certificados vinculados.",
    summary: [{ label: "Ordens", value: orders.length },
      { label: "Concluídas", value: orders.filter((item) => item.state === "completed").length },
      { label: "Em atraso", value: orders.filter((item) => item.due_on < today && item.state !== "completed" && item.state !== "canceled").length }],
    sections: [{
      title: "Ordens e vínculo metrológico",
      columns: [{ label: "Ordem", kind: "number" }, { label: "Serviço" }, { label: "Instrumento" }, { label: "Solicitante" },
        { label: "Executor" }, { label: "Prioridade" }, { label: "Prazo", kind: "date" }, { label: "Estado" }, { label: "Certificado" }],
      rows: orders.map((item) => [item.number, item.title, item.instrument_tag, item.requester_name, item.executor_name,
        priorityLabels[item.priority], item.due_on, stateLabels[item.state], item.calibration?.certificate_number ?? null]),
    }],
  };
}

export function buildScopedReport(
  selected: ReportSelection, instruments: Instrument[], history: CalibrationRecord[], workOrders: ReportWorkOrder[],
  today: string, scopeLabel: string,
): ReportDefinition | null {
  const filters = describeReportSelection(selected, scopeLabel);
  const assets = instruments.filter((item) => matchesAsset(item, selected));
  if (selected.relatorio === "ordens-servico") {
    const hasAssetFilters = !!(selected.area || selected.variavel || selected.criticidade);
    const assetIds = new Set(assets.map((item) => item.id));
    const orders = workOrders.filter((item) => (!hasAssetFilters || assetIds.has(item.instrument_id))
      && inPeriod(item.due_on, selected) && (!selected.estado || item.state === selected.estado));
    return { ...ordersReport(orders, today), filters };
  }

  const historical = readHistoricalCalibrations(history);
  if (usesCalibrationHistory(selected.relatorio) && historical.length !== history.length) return null;
  const executions = historical.filter((item) => matchesAsset(item.snapshot, selected) && inPeriod(item.execution_date, selected)
    && (!selected.resultado || item.result === selected.resultado));
  if (selected.relatorio === "padroes-utilizados") return { ...standardsReport(executions), filters };

  let inventory = assets.filter((item) => inPeriod(item.next_calibration, selected));
  if (selected.relatorio === "calibracoes-vencidas") {
    inventory = inventory.filter((item) => getCalibrationStatus(item, today) === "Vencido");
  }
  const report = buildReportDefinitionsFromHistory(inventory, executions, today).find((item) => item.filename === selected.relatorio);
  return report ? { ...report, title: reportLabels[selected.relatorio], filters: [filters, report.filters].filter(Boolean).join(" · ") } : null;
}
