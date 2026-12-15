import Link from "next/link";
import { Building2, UserRound } from "lucide-react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { getInstrumentScopes } from "../instrumentos/_lib/instrument-scopes";
import { getOperationalDate } from "@/lib/operational-date";
import type { Metadata } from "next";
import { getUserProfile, isWorkspaceReadOnly } from "@/lib/profile";
import { buildReportDefinitions } from "../relatorios/_lib/report-model";
import { CalibrationReviewPanel } from "./_components/calibration-review-panel";
import { getCalibrationReviewQueue } from "./_lib/calibration-review-data";
import { CalibrationWorkspace } from "./_components/calibration-workspace";
import { getExecutionDrafts } from "./_lib/execution-draft-data";
import { getProcedureChoices } from "./_lib/procedure-choice-data";
import { getReferenceChoices } from "./_lib/reference-choice-data";
import { getCalibrationHistory } from "./_lib/calibration-data";
import { getInstruments } from "../instrumentos/_lib/instrument-data";

export const metadata: Metadata = {
  title: "Calibrações | CalibSys",
  description: "Registro e histórico de calibrações de instrumentos.",
};

type Props = {
  searchParams: Promise<{ tag?: string; unidade?: string }>;
};

export default async function CalibracoesPage({ searchParams }: Props) {
  const params = await searchParams;
  const [scopes, profile] = await Promise.all([getInstrumentScopes(), getUserProfile()]);
  const requested = z.uuid().safeParse(params.unidade);
  const scope = requested.success ? scopes?.find(({ id }) => id === requested.data) : undefined;
  if (params.unidade !== undefined && !scope) notFound();
  const canWrite = scope?.canEdit ?? (!!profile && !isWorkspaceReadOnly(profile.role));
  const [instrumentResult, historyResult, referenceChoices, procedureChoices, drafts, reviewQueue] = await Promise.all([
    getInstruments({ workspaceUnitId: scope?.id }),
    getCalibrationHistory(scope?.id),
    scope ? [] : getReferenceChoices(),
    scope ? [] : getProcedureChoices(),
    canWrite ? getExecutionDrafts(scope?.id) : [],
    scope ? getCalibrationReviewQueue(scope.id) : null,
  ]);
  const today = getOperationalDate();
  const report = buildReportDefinitions([], historyResult.calibrations, today)[1];
  const calibrationReport = scope ? { ...report, filters: scope.name } : report;
  const exportContext = {
    company: scope?.company || profile?.company || "CalibSys",
    author: profile?.display_name || profile?.email || "Workspace autenticado",
    referenceDate: today,
    generatedAt: new Date(),
  };

  return (
    <div className="dashboard-page">
      {!!scopes?.length && (
        <nav aria-label="Escopo das calibrações" className="flex flex-wrap gap-2">
          <Button variant={scope ? "outline" : "secondary"} render={<Link href="/calibracoes" aria-current={scope ? undefined : "page"} />}>
            <UserRound aria-hidden="true" /> Calibrações pessoais
          </Button>
          {scopes.map((option) => (
            <Button key={option.id} variant={scope?.id === option.id ? "secondary" : "outline"}
              className="h-auto min-h-10 max-w-full whitespace-normal break-words text-left"
              render={<Link href={"/calibracoes?unidade=" + option.id} aria-current={scope?.id === option.id ? "page" : undefined} />}>
              <Building2 aria-hidden="true" /> {option.company} · {option.name}
            </Button>
          ))}
        </nav>
      )}
      {reviewQueue && <CalibrationReviewPanel queue={reviewQueue} role={scope?.reviewRole} />}
      <CalibrationWorkspace
        instruments={instrumentResult.instruments}
        key={`${profile?.id ?? "unknown"}:${scope?.id ?? "personal"}`}
        accountId={profile?.id}
        workspaceUnitId={scope?.id}
        canWrite={canWrite}
        referenceChoices={referenceChoices}
        procedureChoices={procedureChoices}
        drafts={drafts}
        canAuthorizeReferenceException={profile?.role === "admin"}
        calibrations={historyResult.calibrations}
        today={today}
        initialTag={params.tag ?? ""}
        loadError={instrumentResult.errorMessage ?? historyResult.errorMessage}
        calibrationReport={calibrationReport}
        exportContext={exportContext}
      />
    </div>
  );
}
