import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getOperationalDate } from "@/lib/operational-date";
import { getUserProfile } from "@/lib/profile";
import { getCalibrationHistory } from "../calibracoes/_lib/calibration-data";
import { getInstruments } from "../instrumentos/_lib/instrument-data";
import { getInstrumentScopes } from "../instrumentos/_lib/instrument-scopes";
import { getWorkOrdersForReport } from "../ordens-servico/_lib/work-order-data";
import { ReportCard } from "./_components/report-card";
import { ReportFilters } from "./_components/report-filters";
import { ReportPreview } from "./_components/report-preview";
import { readHistoricalCalibrations } from "./_lib/report-model";
import { reportSelection, usesCalibrationHistory } from "./_lib/report-selection";
import { buildScopedReport } from "./_lib/scoped-report-model";

export const metadata: Metadata = {
  title: "Relatórios | CalibSys",
  description: "Relatórios técnicos e exportação para Excel e PDF.",
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function RelatoriosPage({ searchParams }: Props) {
  const [query, scopes, profile] = await Promise.all([searchParams, getInstrumentScopes("/relatorios"), getUserProfile()]);
  const parsed = reportSelection.safeParse(query);
  const selected = parsed.success ? parsed.data : reportSelection.parse({ relatorio: query.relatorio });
  const scope = scopes?.find((item) => item.id === selected.unidade);
  if (selected.unidade && !scope) notFound();

  const today = getOperationalDate();
  const historyReport = usesCalibrationHistory(selected.relatorio);
  const ordersReport = selected.relatorio === "ordens-servico";
  const needsUnit = ordersReport && !scope;
  const load = parsed.success && !needsUnit;
  const [inventory, history, orders] = await Promise.all([
    load && !historyReport ? getInstruments({ workspaceUnitId: scope?.id, all: true }) : null,
    load && historyReport ? getCalibrationHistory(scope?.id, { complete: true, from: selected.de, to: selected.ate }) : null,
    load && ordersReport && scope ? getWorkOrdersForReport(scope.id, { from: selected.de, to: selected.ate, state: selected.estado || undefined }) : null,
  ]);
  const instruments = inventory?.instruments ?? [];
  const calibrations = history?.calibrations ?? [];
  const assets = historyReport ? readHistoricalCalibrations(calibrations).map((entry) => entry.snapshot) : instruments;
  const options = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const areas = options([selected.area, ...assets.map((asset) => asset.area)]);
  const variables = options([selected.variavel, ...assets.map((asset) => asset.variable)]);
  const scopeLabel = scope ? scope.company + " · Unidade " + scope.name : "Inventário pessoal";
  const loadError = inventory?.errorMessage ?? history?.errorMessage ?? (load && ordersReport && orders === null
    ? "Não foi possível consultar as ordens da unidade." : null);
  const report = load && !loadError ? buildScopedReport(selected, instruments, calibrations, orders ?? [], today, scopeLabel) : null;
  const context = {
    company: scope?.company || profile?.company || "CalibSys",
    author: profile?.display_name || profile?.email || "Workspace autenticado",
    referenceDate: today,
    generatedAt: new Date(),
  };

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div><h1>Relatórios e histórico</h1><p className="dashboard-subtitle">Filtre os registros, confira os totais e exporte em PDF ou Excel.</p></div>
      </div>
      <ReportFilters key={JSON.stringify(selected)} values={selected} scopes={scopes ?? []} areas={areas} variables={variables} />
      {!parsed.success ? <Alert variant="destructive"><AlertDescription>Confira os filtros. A data inicial deve ser anterior ou igual à final.</AlertDescription></Alert>
        : needsUnit ? <Empty><EmptyHeader><EmptyTitle>Selecione uma unidade para consultar ordens de serviço.</EmptyTitle></EmptyHeader></Empty>
        : !report ? <Alert variant="destructive"><AlertDescription>{loadError ?? "Alguns registros têm dados históricos inválidos. A exportação ficou indisponível."}</AlertDescription></Alert>
        : <>
          <ReportCard report={report} context={context} unitId={scope?.id} />
          <ReportPreview report={report} selected={selected} />
        </>}
    </div>
  );
}
