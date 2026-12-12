import { getOperationalDate } from "@/lib/operational-date";
import type { Metadata } from "next";
import { getInstruments } from "../instrumentos/_lib/instrument-data";
import { getCalibrationStatus } from "@/types/calibration";
import { InstrumentFormDialog } from "../instrumentos/_components/instrument-form-dialog";
import { InstrumentExportButton } from "../instrumentos/_components/instrument-export-button";
import { InstrumentList } from "../instrumentos/_components/instrument-list";
import { InstrumentSearchForm } from "../instrumentos/_components/instrument-search-form";
import { getUserProfile } from "@/lib/profile";
import { buildReportDefinitions } from "../relatorios/_lib/report-model";

export const metadata: Metadata = {
  title: "Planejamento | CalibSys",
  description: "Planejamento e acompanhamento dos vencimentos de calibração.",
};

type SearchParams = {
  q?: string;
  variable?: string;
  status?: string;
  area?: string;
};

type Props = {
  searchParams: Promise<SearchParams>;
};

export default async function PlanejamentoPage({ searchParams }: Props) {
  const params = await searchParams;
  const [{ instruments, errorMessage }, profile] = await Promise.all([
    getInstruments(),
    getUserProfile(),
  ]);
  const today = getOperationalDate();
  const query = params.q?.trim().toLocaleLowerCase("pt-BR") ?? "";
  const variable = params.variable ?? "Todas";
  const status = params.status ?? "Todas";
  const area = params.area ?? "Todas";
  const areas = [...new Set(instruments.map((item) => item.area).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const filtered = instruments
    .filter((item) => {
      const matchesQuery = !query || [item.tag, item.description, item.manufacturer, item.location, item.area]
        .some((value) => value.toLocaleLowerCase("pt-BR").includes(query));
      const matchesVariable = variable === "Todas" || item.variable === variable;
      const matchesStatus = status === "Todas" || getCalibrationStatus(item, today) === status;
      const matchesArea = area === "Todas" || item.area === area;
      return matchesQuery && matchesVariable && matchesStatus && matchesArea;
    })
    .sort((left, right) =>
      (left.next_calibration ?? "9999").localeCompare(right.next_calibration ?? "9999"),
    );
  const exportContext = {
    company: profile?.company || "CalibSys",
    author: profile?.display_name || profile?.email || "Workspace autenticado",
    referenceDate: today,
    generatedAt: new Date(),
  };
  const planningReport = {
    ...buildReportDefinitions(filtered, [], today)[4],
    filters: [
      query ? `Busca: ${params.q}` : "",
      variable !== "Todas" ? `Variável: ${variable}` : "",
      status !== "Todas" ? `Situação: ${status}` : "",
      area !== "Todas" ? `Área: ${area}` : "",
    ].filter(Boolean).join(" · ") || "Todos os instrumentos",
  };

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">CALIBSYS</p>
          <h1>Planejamento de calibrações</h1>
          <p className="dashboard-subtitle">Priorize vencimentos e mantenha seu plano em dia.</p>
        </div>
        <div className="dashboard-heading-actions instrument-heading-actions">
          <InstrumentExportButton report={planningReport} context={exportContext} />
          <InstrumentFormDialog mode="create" label="Novo instrumento" />
        </div>
      </div>

      <InstrumentSearchForm
        initialQuery={params.q ?? ""}
        initialVariable={variable}
        initialStatus={status}
        initialArea={area}
        areas={areas}
      />

      {errorMessage ? (
        <div className="dashboard-empty" role="alert">{errorMessage}</div>
      ) : (
        <InstrumentList today={today} instruments={filtered} planning totalCount={instruments.length} />
      )}
    </div>
  );
}
