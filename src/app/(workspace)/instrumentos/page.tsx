import { Alert, AlertDescription } from "@/components/ui/alert";
import { Building2, Upload, UserRound } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getOperationalDate } from "@/lib/operational-date";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import {
  getCalibrationStatus,
  type CalibrationStatus,
} from "@/types/calibration";
import { getUserProfile, isWorkspaceReadOnly } from "@/lib/profile";
import { getInstruments } from "./_lib/instrument-data";
import { InstrumentList } from "./_components/instrument-list";
import { InstrumentExportButton } from "./_components/instrument-export-button";
import { InstrumentFormDialog } from "./_components/instrument-form-dialog";
import { InstrumentSearchForm } from "./_components/instrument-search-form";
import { getInstrumentScopes } from "./_lib/instrument-scopes";
import { buildReportDefinitions } from "../relatorios/_lib/report-model";

export const metadata: Metadata = {
  title: "Instrumentos | CalibSys",
  description: "Gestão do inventário de instrumentos e suas faixas de medição.",
};

type SearchParams = {
  unidade?: string;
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
  const [scopes, profile] = await Promise.all([
    getInstrumentScopes(),
    getUserProfile(),
  ]);
  const requested = z.uuid().safeParse(params.unidade);
  const scope = requested.success
    ? scopes?.find(({ id }) => id === requested.data)
    : undefined;
  if (params.unidade !== undefined && !scope && scopes) notFound();
  const canExport = scope
    ? scope.canEdit || scope.role === "auditor"
    : !!profile && !isWorkspaceReadOnly(profile.role);
  const canEdit =
    scope?.canEdit ??
    (params.unidade === undefined &&
      !!profile &&
      !isWorkspaceReadOnly(profile.role));
  const { instruments, errorMessage } =
    params.unidade !== undefined && !scope
      ? {
          instruments: [],
          errorMessage: "Não foi possível consultar o inventário da unidade.",
        }
      : await getInstruments({ workspaceUnitId: scope?.id });
  const today = getOperationalDate();
  const query = params.q?.trim().toLocaleLowerCase("pt-BR") ?? "";
  const variable = params.variable ?? "Todas";
  const status = params.status ?? "Todas";
  const area = params.area ?? "Todas";
  const areas = [
    ...new Set(instruments.map((item) => item.area).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const filteredInstruments = instruments.filter((item) => {
    const matchesQuery =
      !query ||
      [
        item.tag,
        item.description,
        item.manufacturer,
        item.location,
        item.area,
      ].some((value) => value.toLocaleLowerCase("pt-BR").includes(query));
    const matchesVariable = variable === "Todas" || item.variable === variable;
    const matchesStatus =
      status === "Todas" ||
      getCalibrationStatus(item, today) === (status as CalibrationStatus);
    const matchesArea = area === "Todas" || item.area === area;
    return matchesQuery && matchesVariable && matchesStatus && matchesArea;
  });
  const activeFilters =
    [
      query ? `Busca: ${params.q}` : "",
      variable !== "Todas" ? `Variável: ${variable}` : "",
      status !== "Todas" ? `Situação: ${status}` : "",
      area !== "Todas" ? `Área: ${area}` : "",
    ]
      .filter(Boolean)
      .join(" · ") || "Todos os instrumentos";
  const inventoryReport = {
    ...buildReportDefinitions(filteredInstruments, [], today)[0],
    filters: scope ? scope.name + " · " + activeFilters : activeFilters,
  };
  const exportContext = {
    company: scope?.company || profile?.company || "CalibSys",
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
            {scope ? scope.company + " · " + scope.name : "Inventário pessoal"}
          </p>
        </div>
        <div className="dashboard-heading-actions instrument-heading-actions">
          {canEdit && !scope && (
            <Button
              variant="outline"
              render={<Link href="/instrumentos/importar?escopo=pessoal" />}
            >
              <Upload aria-hidden="true" /> Importar instrumentos
            </Button>
          )}
          {canExport && !errorMessage && (
            <InstrumentExportButton
              report={inventoryReport}
              context={exportContext}
              workspaceUnitId={scope?.id}
            />
          )}
          {canEdit && (
            <InstrumentFormDialog
              key={scope?.id ?? "personal"}
              mode="create"
              label="Novo instrumento"
              workspaceUnitId={scope?.id}
            />
          )}
        </div>
      </div>

      {!!scopes?.length && (
        <nav
          aria-label="Inventários disponíveis"
          className="flex flex-wrap gap-2"
        >
          {scopes.map((option) => (
            <Button
              key={option.id}
              variant={scope?.id === option.id ? "secondary" : "outline"}
              className="h-auto min-h-10 max-w-full whitespace-normal break-words text-left"
              render={
                <Link
                  href={"/instrumentos?unidade=" + option.id}
                  aria-current={scope?.id === option.id ? "page" : undefined}
                />
              }
            >
              <Building2 aria-hidden="true" /> {option.company} · {option.name}
            </Button>
          ))}
        </nav>
      )}
      {scope && !canEdit && (
        <p className="text-sm text-muted-foreground">
          Inventário da unidade disponível para consulta.
        </p>
      )}
      <InstrumentSearchForm
        key={scope?.id ?? "personal"}
        initialQuery={params.q ?? ""}
        initialVariable={variable}
        initialStatus={status}
        initialArea={area}
        areas={areas}
      />

      {errorMessage ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : (
        <InstrumentList
          today={today}
          instruments={filteredInstruments}
          totalCount={instruments.length}
          canEdit={canEdit}
          workspaceUnitId={scope?.id}
        />
      )}
    </div>
  );
}
