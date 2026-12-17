import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertTitle, AlertAction } from "@/components/ui/alert";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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

  const [events, operator] = await Promise.all([
    getInstrumentEvents(instrument.id),
    getInstrumentOperator({ workspaceUnitId: instrument.workspace_unit_id }),
  ]);
  const scopes = await getInstrumentScopes(instrument.workspace_unit_id ? "/nao-conformidades" : "/instrumentos");
  const transferScopes = instrument.workspace_unit_id === null && operator.status === "allowed"
    ? scopes?.filter((scope) => scope.canEdit)
    : undefined;
  const canViewNonconformity = !!scopes?.some((scope) => scope.id === instrument.workspace_unit_id);
  const status = getCalibrationStatus(
    instrument,
    getOperationalDate(),
  );

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">CALIBSYS</p>
          <h1>{instrument.tag}</h1>
          <p className="dashboard-subtitle">{instrument.description}</p>
        </div>
      </div>

      {instrument.workspace_unit_id && instrument.operational_status === "Bloqueado" && (
        <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-3 has-data-[slot=alert-action]:pr-3">
          <AlertTitle>Instrumento bloqueado para operação.</AlertTitle>
          {canViewNonconformity && <AlertAction className="static"><Button variant="outline" render={<Link href={"/nao-conformidades?unidade=" + instrument.workspace_unit_id + "&instrumento=" + instrument.id} />}>
            <AlertTriangle aria-hidden="true" /> Consultar não conformidades
          </Button></AlertAction>}
        </Alert>
      )}
      <Card aria-label="Dados do instrumento">
        <CardHeader>
          <CardTitle><h2 className="font-semibold">Dados do instrumento</h2></CardTitle>
          <CardDescription>Visão dos campos cadastrados para este instrumento.</CardDescription>
          <CardAction><Badge variant="secondary" className={
            status === "Em dia" ? "bg-success-soft text-success"
              : status === "Próximo do vencimento" ? "bg-warning-soft text-warning"
              : status === "Sem calibração" ? undefined : "bg-danger-soft text-danger"
          }>{status}</Badge></CardAction>
        </CardHeader>
        <CardContent>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 [&_dt]:text-xs [&_dt]:font-medium [&_dt]:text-muted-foreground [&_dd]:break-words">
          <div><dt>Tag</dt><dd>{instrument.tag}</dd></div>
          <div><dt>Variável</dt><dd>{instrument.variable}</dd></div>
          <div><dt>Fabricante</dt><dd>{instrument.manufacturer || "—"}</dd></div>
          <div><dt>Modelo</dt><dd>{instrument.model || "—"}</dd></div>
          <div><dt>Número de série</dt><dd>{instrument.serial_number || "—"}</dd></div>
          <div><dt>Localização</dt><dd>{instrument.location || "—"}</dd></div>
          <div><dt>KKS</dt><dd>{instrument.kks ?? "—"}</dd></div>
          <div><dt>Planta</dt><dd>{instrument.plant ?? "—"}</dd></div>
          <div><dt>Área / setor</dt><dd>{instrument.area}</dd></div>
          <div><dt>Unidade</dt><dd>{instrument.unit}</dd></div>
          <div><dt>Faixa mínima</dt><dd>{instrument.range_min}</dd></div>
          <div><dt>Faixa máxima</dt><dd>{instrument.range_max}</dd></div>
          <div><dt>Tolerância</dt><dd>{instrument.tolerance} %</dd></div>
          <div><dt>Frequência</dt><dd>{instrument.frequency_months} meses</dd></div>
          <div><dt>Última calibração</dt><dd>{formatDateLabel(instrument.last_calibration)}</dd></div>
          <div><dt>Próxima calibração</dt><dd>{formatDateLabel(instrument.next_calibration)}</dd></div>
          <div><dt>Técnico de calibração</dt><dd>{instrument.technician || "—"}</dd></div>
          <div><dt>Responsável pelo instrumento</dt><dd>{instrument.responsible ?? "Não informado"}</dd></div>
          <div><dt>Resolução</dt><dd>{instrument.resolution === null ? "Não informada" : `${instrument.resolution} ${instrument.unit}`}</dd></div>
          <div><dt>Criticidade</dt><dd>{instrument.criticality ?? "Não informada"}</dd></div>
          <div><dt>Estado operacional</dt><dd>{instrument.operational_status ?? "Não informado"}</dd></div>
          <div><dt>Sinal de saída</dt><dd>{instrument.output_signal || "—"}</dd></div>
          <div><dt>Último resultado</dt><dd>{instrument.last_result || "—"}</dd></div>
        </dl>
        </CardContent>
      </Card>
      <InstrumentQrCard id={instrument.id} tag={instrument.tag} />
      <InstrumentCalibrationHistory id={instrument.id} unitId={instrument.workspace_unit_id} page={calibrationPage} />
      {!!transferScopes?.length && <InstrumentTransferForm instrumentId={instrument.id} scopes={transferScopes} />}
      <InstrumentEventList instrumentId={instrument.id} events={events} canEdit={operator.status === "allowed"} />
    </div>
  );
}
