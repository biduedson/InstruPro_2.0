import { Alert, AlertDescription } from "@/components/ui/alert";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, ListChecks, UserRound } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { getOperationalDate } from "@/lib/operational-date";
import { getUserProfile, isWorkspaceReadOnly } from "@/lib/profile";
import { getInstruments } from "../instrumentos/_lib/instrument-data";
import { getInstrumentScopes } from "../instrumentos/_lib/instrument-scopes";
import { InstrumentFormDialog } from "../instrumentos/_components/instrument-form-dialog";
import { InstrumentExportButton } from "../instrumentos/_components/instrument-export-button";
import { InstrumentList } from "../instrumentos/_components/instrument-list";
import {
  buildReportDefinitions,
  buildMonthlyPlanningReport,
} from "../relatorios/_lib/report-model";
import { PlanningCalendarView } from "./_components/planning-calendar-view";
import { PlanningFilters } from "./_components/planning-filters";
import { PlanningSummary } from "./_components/planning-summary";
import {
  buildPlanningCalendar,
  filterPlanningInstruments,
  parsePlanningParams,
  planningHref,
  shiftPlanningMonth,
  summarizePlanningDeadlines,
} from "./_lib/planning-calendar";

export const metadata: Metadata = {
  title: "Planejamento | CalibSys",
  description: "Planejamento e acompanhamento dos vencimentos de calibração.",
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PlanejamentoPage({ searchParams }: Props) {
  const [query, scopes, profile] = await Promise.all([
    searchParams,
    getInstrumentScopes("/planejamento"),
    getUserProfile(),
  ]);
  const requested = z.uuid().optional().safeParse(query.unidade);
  if (!requested.success) notFound();
  const scope = scopes?.find((unit) => unit.id === requested.data);
  if (requested.data && scopes && !scope) notFound();
  const unitId = scope?.id;
  const canEdit =
    scope?.canEdit ??
    (!requested.data && !!profile && !isWorkspaceReadOnly(profile.role));
  const { instruments, errorMessage } =
    requested.data && !scope
      ? {
          instruments: [],
          errorMessage: "Não foi possível consultar o inventário da unidade.",
        }
      : await getInstruments({ workspaceUnitId: unitId, all: true });

  const today = getOperationalDate();
  const params = parsePlanningParams(query, today);
  const areas = [
    ...new Set(instruments.map((item) => item.area).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const filtered = filterPlanningInstruments(instruments, params, today);
  const calendar =
    params.visao === "calendario"
      ? buildPlanningCalendar(filtered, params.mes)
      : null;
  const listHref = planningHref({ ...params, visao: "lista" }, unitId);
  const calendarHref = planningHref({ ...params, visao: "calendario" }, unitId);
  const previous = shiftPlanningMonth(params.mes, -1);
  const next = shiftPlanningMonth(params.mes, 1);
  const exportContext = {
    company: scope?.company || profile?.company || "CalibSys",
    author: profile?.display_name || profile?.email || "Workspace autenticado",
    referenceDate: today,
    generatedAt: new Date(),
  };
  const report = calendar
    ? buildMonthlyPlanningReport(calendar.scheduled, params.mes, today)
    : buildReportDefinitions(filtered, [], today)[4];
  const planningReport = {
    ...report,
    filters: [
      report.filters,
      scope ? "Unidade: " + scope.name : "Inventário pessoal",
      params.q && "Busca: " + params.q,
      params.variable && "Variável: " + params.variable,
      params.status && "Situação: " + params.status,
      params.area && "Área: " + params.area,
      params.criticality &&
        (params.criticality === "sem"
          ? "Sem criticidade"
          : "Criticidade: " + params.criticality),
    ]
      .filter(Boolean)
      .join(" · "),
  };

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Planejamento de calibrações</h1>
          <p className="dashboard-subtitle">
            Organize vencimentos e distribua o trabalho por área.
          </p>
        </div>
        <div className="dashboard-heading-actions instrument-heading-actions">
          <Button
            variant="outline"
            render={
              <Link
                href={
                  unitId
                    ? "/ordens-servico?unidade=" + unitId
                    : "/ordens-servico"
                }
              />
            }
          >
            <ListChecks aria-hidden="true" /> Ordens de serviço
          </Button>
          {!errorMessage && (
            <InstrumentExportButton
              report={planningReport}
              context={exportContext}
              workspaceUnitId={unitId}
            />
          )}
          {canEdit && (
            <InstrumentFormDialog
              key={unitId ?? "personal"}
              mode="create"
              label="Novo instrumento"
              workspaceUnitId={unitId}
            />
          )}
        </div>
      </div>
      {!!scopes?.length && (
        <nav
          className="flex flex-wrap gap-2"
          aria-label="Inventário do planejamento"
        >
          <Button
            variant={!requested.data ? "secondary" : "outline"}
            render={
              <Link
                href={planningHref({
                  ...params,
                  area: unitId ? "" : params.area,
                })}
                aria-current={!requested.data ? "page" : undefined}
              />
            }
          >
            <UserRound aria-hidden="true" /> Pessoal
          </Button>
          {scopes.map((unit) => (
            <Button
              key={unit.id}
              variant={unit.id === unitId ? "secondary" : "outline"}
              render={
                <Link
                  href={planningHref(
                    { ...params, area: unit.id === unitId ? params.area : "" },
                    unit.id,
                  )}
                  aria-current={unit.id === unitId ? "page" : undefined}
                />
              }
            >
              <Building2 aria-hidden="true" /> {unit.company} · {unit.name}
            </Button>
          ))}
        </nav>
      )}
      {!errorMessage && (
        <PlanningSummary
          deadlines={summarizePlanningDeadlines(instruments, today)}
        />
      )}
      <PlanningFilters
        key={planningHref(params, unitId)}
        params={params}
        areas={areas}
        unitId={unitId}
        listHref={listHref}
        calendarHref={calendarHref}
        resetHref={planningHref(
          parsePlanningParams({ visao: params.visao, mes: params.mes }, today),
          unitId,
        )}
      />
      {errorMessage ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : calendar ? (
        <PlanningCalendarView
          calendar={calendar}
          month={params.mes}
          today={today}
          previousHref={
            previous ? planningHref({ ...params, mes: previous }, unitId) : null
          }
          nextHref={
            next ? planningHref({ ...params, mes: next }, unitId) : null
          }
          todayHref={planningHref(
            { ...params, mes: today.slice(0, 7) },
            unitId,
          )}
          listHref={listHref}
        />
      ) : (
        <InstrumentList
          today={today}
          instruments={filtered}
          planning
          totalCount={instruments.length}
          canEdit={canEdit}
          workspaceUnitId={unitId}
        />
      )}
    </div>
  );
}
