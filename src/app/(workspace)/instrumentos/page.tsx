import type { Metadata } from "next";
import { getCalibrationStatus, type CalibrationStatus } from "@/types/calibration";
import { getUserProfile } from "@/lib/profile";
import { getInstruments } from "./_lib/instrument-data";
import { InstrumentList } from "./_components/instrument-list";
import { InstrumentExportButton } from "./_components/instrument-export-button";
import { InstrumentFormDialog } from "./_components/instrument-form-dialog";
import { InstrumentSearchForm } from "./_components/instrument-search-form";
import { buildReportDefinitions } from "../relatorios/_lib/report-model";

export const metadata: Metadata = {
  title: "Instrumentos | CalibSys",
  description: "Gestão do inventário de instrumentos e suas faixas de medição.",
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

export default async function InstrumentosPage({ searchParams }: Props) {
  const params = await searchParams;
  const [{ instruments, errorMessage }, profile] = await Promise.all([
    getInstruments(),
    getUserProfile(),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const query = params.q?.trim().toLocaleLowerCase("pt-BR") ?? "";
  const variable = params.variable ?? "Todas";
  const status = params.status ?? "Todas";
  const area = params.area ?? "Todas";
  const areas = [...new Set(instruments.map((item) => item.area).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const filteredInstruments = instruments.filter((item) => {
    const matchesQuery = !query || [item.tag, item.description, item.manufacturer, item.location, item.area]
      .some((value) => value.toLocaleLowerCase("pt-BR").includes(query));
    const matchesVariable = variable === "Todas" || item.variable === variable;
    const matchesStatus = status === "Todas" || getCalibrationStatus(item, today) === status as CalibrationStatus;
    const matchesArea = area === "Todas" || item.area === area;
    return matchesQuery && matchesVariable && matchesStatus && matchesArea;
  });
  const activeFilters = [
    query ? `Busca: ${params.q}` : "",
    variable !== "Todas" ? `Variável: ${variable}` : "",
    status !== "Todas" ? `Situação: ${status}` : "",
    area !== "Todas" ? `Área: ${area}` : "",
  ].filter(Boolean).join(" · ") || "Todos os instrumentos";
  const inventoryReport = {
    ...buildReportDefinitions(filteredInstruments, [], today)[0],
    filters: activeFilters,
  };
  const exportContext = {
    company: profile?.company || "CalibSys",
    author: profile?.display_name || profile?.email || "Workspace autenticado",
    referenceDate: today,
    generatedAt: new Date(),
  };

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">CALIBSYS</p>
          <h1>Instrumentos</h1>
          <p className="dashboard-subtitle">
            Cadastre e mantenha o inventário de instrumentos e suas faixas de medição.
          </p>
        </div>
        <div className="dashboard-heading-actions instrument-heading-actions">
          <InstrumentExportButton report={inventoryReport} context={exportContext} />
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
        <div className="dashboard-empty" role="alert">
          {errorMessage}
        </div>
      ) : (
        <InstrumentList instruments={filteredInstruments} />
      )}
    </div>
  );
}
