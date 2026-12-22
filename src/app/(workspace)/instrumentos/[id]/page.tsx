import Link from "next/link";
import { AlertTriangle, ArrowLeft, Plus } from "lucide-react";
import { Alert, AlertTitle, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { canViewWorkspaceModule } from "@/lib/workspace-modules";
import { InstrumentStatusBadge } from "../_components/instrument-status-badge";
import { InstrumentTechnicalCard } from "../_components/instrument-technical-card";
import { getOperationalDate } from "@/lib/operational-date";
import type { Metadata } from "next";
import { z } from "zod";
import { InstrumentCalibrationHistory } from "../_components/instrument-calibration-history";
import { InstrumentQrCard } from "../_components/instrument-qr-card";
import { notFound } from "next/navigation";
import { getInstrumentOperator } from "../_lib/instrument-access";
import { getInstrumentScopes } from "../_lib/instrument-scopes";
import { InstrumentTransferForm } from "../_components/instrument-transfer-form";
import { getInstrumentById } from "../_lib/instrument-data";
import { getInstrumentEvents } from "../_lib/instrument-events";
import { InstrumentEventList } from "../_components/instrument-event-list";
import { formatDateLabel, getCalibrationStatus } from "@/types/calibration";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await params;
  return { title: "Instrumento | CalibSys" };
}

export default async function InstrumentoDetailPage({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const calibrationPage = z.coerce.number().int().min(1).max(100000).catch(1).parse(query.paginaCalibracoes);
  const instrument = await getInstrumentById(id);

  if (!instrument) {
    notFound();
  }

  const [events, operator, scopes] = await Promise.all([
    getInstrumentEvents(instrument.id),
    getInstrumentOperator({ workspaceUnitId: instrument.workspace_unit_id }),
    getInstrumentScopes(),
  ]);
  const unit = scopes?.find((scope) => scope.id === instrument.workspace_unit_id);
  const transferScopes = instrument.workspace_unit_id === null && operator.status === "allowed"
    ? scopes?.filter((scope) => scope.canEdit)
    : undefined;
  const canViewNonconformity = !!unit && canViewWorkspaceModule("/nao-conformidades", unit.role);
  const canCalibrate = operator.status === "allowed"
    && instrument.operational_status !== "Bloqueado"
    && (instrument.workspace_unit_id === null
      || (!!unit?.canEdit && canViewWorkspaceModule("/calibracoes", unit.role)));
  const calibrationQuery = new URLSearchParams({ tag: instrument.tag });
  if (instrument.workspace_unit_id) calibrationQuery.set("unidade", instrument.workspace_unit_id);
  const inventoryHref = instrument.workspace_unit_id
    ? "/instrumentos?unidade=" + instrument.workspace_unit_id
    : "/instrumentos";
  const status = getCalibrationStatus(
    instrument,
    getOperationalDate(),
  );

  return (
    <div className="dashboard-page">
      <div>
        <Button variant="outline" size="sm" render={<Link href={inventoryHref} />}>
          <ArrowLeft aria-hidden="true" /> Voltar aos instrumentos
        </Button>
      </div>
      <header className="dashboard-page-heading">
        <div className="min-w-0">
          <h1 className="wrap-anywhere">{instrument.tag} · {instrument.description}</h1>
          <p className="dashboard-subtitle">
            {[instrument.area, unit?.name].filter(Boolean).join(" / ")}
          </p>
        </div>
        {canCalibrate && (
          <Button render={<Link href={"/calibracoes?" + calibrationQuery + "#nova-calibracao"} />}>
            <Plus aria-hidden="true" /> Nova calibração
          </Button>
        )}
      </header>

      {status === "Vencido" && (
        <Alert className="border-danger/20 bg-danger-soft text-danger">
          <AlertTriangle aria-hidden="true" />
          <AlertTitle>Calibração vencida</AlertTitle>
          <AlertDescription className="text-danger">
            O prazo deste instrumento venceu em {formatDateLabel(instrument.next_calibration)}.
          </AlertDescription>
        </Alert>
      )}
      {instrument.workspace_unit_id && instrument.operational_status === "Bloqueado" && (
        <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-3 has-data-[slot=alert-action]:pr-3">
          <AlertTitle>Instrumento bloqueado para operação.</AlertTitle>
          {canViewNonconformity && <AlertAction className="static"><Button variant="outline" render={<Link href={"/nao-conformidades?unidade=" + instrument.workspace_unit_id + "&instrumento=" + instrument.id} />}>
            <AlertTriangle aria-hidden="true" /> Consultar não conformidades
          </Button></AlertAction>}
        </Alert>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <InstrumentTechnicalCard instrument={instrument} />
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle><h2 className="font-semibold">Resumo da calibração</h2></CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 [&_dd]:mt-1 [&_dd]:wrap-anywhere [&_dt]:text-xs [&_dt]:font-medium [&_dt]:text-muted-foreground">
              <div><dt>Situação</dt><dd><InstrumentStatusBadge status={status} /></dd></div>
              <div><dt>Última calibração</dt><dd>{formatDateLabel(instrument.last_calibration)}</dd></div>
              <div><dt>Próxima calibração</dt><dd>{formatDateLabel(instrument.next_calibration)}</dd></div>
              <div><dt>Periodicidade</dt><dd>{instrument.frequency_months} meses</dd></div>
              <div><dt>Tolerância</dt><dd>{instrument.tolerance} %</dd></div>
              <div><dt>Técnico de calibração</dt><dd>{instrument.technician || "—"}</dd></div>
              <div><dt>Último resultado</dt><dd>{instrument.last_result || "—"}</dd></div>
            </dl>
          </CardContent>
        </Card>
      </div>
      <InstrumentCalibrationHistory id={instrument.id} unitId={instrument.workspace_unit_id} page={calibrationPage} />
      <InstrumentQrCard id={instrument.id} tag={instrument.tag} />
      {!!transferScopes?.length && <InstrumentTransferForm instrumentId={instrument.id} scopes={transferScopes} />}
      <InstrumentEventList instrumentId={instrument.id} events={events} canEdit={operator.status === "allowed"} />
    </div>
  );
}
