"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldLabel, FieldSet } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type { CalibrationRecord } from "@/app/_actions/calibration-actions";
import type { Instrument } from "@/types/calibration";
import type { ProcedureChoice } from "../_lib/procedure-choice";
import type { ReferenceChoice } from "../_lib/reference-choice";
import type { ExecutionDraftSummary } from "../_lib/execution-draft";
import { useCalibrationExecution } from "../_hooks/use-calibration-execution";
import { CalibrationAutomaticReadings } from "./calibration-automatic-readings";
import { CalibrationOfflinePanel } from "./calibration-offline-panel";
import { useNetworkAvailability } from "../_hooks/use-network-availability";
import { CalibrationDraftList } from "./calibration-draft-list";
import { CalibrationHistory } from "./calibration-history";
import { CalibrationMeasurementFile } from "./calibration-measurement-file";
import { CalibrationMeasurements } from "./calibration-measurements";
import { CalibrationMetadataFields } from "./calibration-metadata-fields";
import { CalibrationDecisionPanel } from "./calibration-decision-panel";
import { ReportExportButton } from "@/components/shared/report-export-button";
import type { ExportContext } from "@/app/(workspace)/relatorios/_lib/report-export";
import type { ReportDefinition } from "@/app/(workspace)/relatorios/_lib/report-model";
import {
  Plus,
  ArrowRight,
  CalendarDays,
  Gauge,
  Inbox,
  Target,
  Waves,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

type Props = {
  instruments: Instrument[];
  workspaceUnitId?: string;
  canWrite: boolean;
  canExport: boolean;
  accountId?: string;
  referenceChoices: ReferenceChoice[] | null;
  procedureChoices: ProcedureChoice[] | null;
  canAuthorizeReferenceException: boolean;
  calibrations: CalibrationRecord[];
  drafts: ExecutionDraftSummary[] | null;
  today: string;
  initialTag: string;
  loadError: string | null;
  calibrationReport: ReportDefinition;
  exportContext: ExportContext;
};

export function CalibrationWorkspace({
  instruments,
  workspaceUnitId,
  canWrite,
  canExport,
  accountId,
  referenceChoices,
  procedureChoices,
  canAuthorizeReferenceException,
  calibrations,
  drafts,
  today,
  initialTag,
  loadError,
  calibrationReport,
  exportContext,
}: Props) {
  const online = useNetworkAvailability();
  const {
    instrumentId,
    points,
    phase,
    setPhase,
    cycle,
    setCycle,
    metadata,
    setMetadata,
    procedureId,
    referenceId,
    setReferenceId,
    exceptionReason,
    setExceptionReason,
    instrument,
    compatibleProcedures,
    compatibleReferences,
    plan,
    exceptionRequired,
    hasCarriedEvidence,
    captureOfflineDraft,
    restoreOfflineDraft,
    acceptOfflineSync,
    draftIdentity,
    job,
    notice,
    errorMessage,
    saved,
    preview,
    canConfirmMeasurementFile,
    importMeasurementFile,
    selectInstrument,
    selectProcedure,
    changePoint,
    applyAutomaticReadings,
    addPhase,
    addPoint,
    saveDraft,
    openDraft,
    submit,
    reset,
  } = useCalibrationExecution({
    instruments,
    workspaceUnitId,
    referenceChoices,
    procedureChoices,
    canAuthorizeReferenceException,
    today,
    initialTag,
  });

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Calibrações</h1>
          <p className="dashboard-subtitle">
            Registre execuções e consulte resultados por instrumento.
          </p>
        </div>
        <div className="dashboard-heading-actions flex-wrap">
          {canExport && (
            <ReportExportButton
              report={calibrationReport}
              context={exportContext}
              label="Exportar histórico"
              workspaceUnitId={workspaceUnitId}
            />
          )}
          {canWrite && (
            <Button render={<a href="#nova-calibracao" />}>
              <Plus aria-hidden="true" /> Nova calibração
            </Button>
          )}
        </div>
      </div>
      {loadError && (
        <Alert variant="destructive">
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      )}
      {workspaceUnitId && (
        <p className="text-sm text-muted-foreground">
          {canWrite
            ? "Novas execuções usam leituras manuais. Rascunhos são visíveis apenas para quem os criou."
            : "Histórico da unidade disponível para consulta."}
        </p>
      )}
      <CalibrationHistory
        calibrations={calibrations}
        instruments={instruments}
        workspaceUnitId={workspaceUnitId}
      />
      {canWrite && (
        <>
          <CalibrationDraftList
            drafts={drafts}
            instruments={instruments}
            activeId={draftIdentity?.id}
            busy={!online || job !== null}
            onOpen={openDraft}
          />
          {notice && (
            <Alert role="status">
              <AlertDescription>{notice}</AlertDescription>
            </Alert>
          )}
          {errorMessage && (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}
          <form
            id="nova-calibracao"
            tabIndex={-1}
            onSubmit={submit}
            className="w-full scroll-mt-28 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                {draftIdentity?.version && !saved
                  ? "Rascunho de calibração"
                  : "Nova calibração"}
              </h2>
              {draftIdentity?.version && !saved && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={reset}
                  disabled={job !== null}
                >
                  <Plus aria-hidden="true" /> Nova calibração
                </Button>
              )}
            </div>

            <FieldSet
              disabled={job !== null || Boolean(saved)}
              className="min-w-0 gap-5"
            >
              <Card
                role="region"
                aria-labelledby="calibration-instrument-heading"
              >
                <CardHeader>
                  <CardTitle>
                    <h2
                      id="calibration-instrument-heading"
                      className="flex items-center gap-2"
                    >
                      <Gauge
                        size={16}
                        className="text-primary"
                        aria-hidden="true"
                      />
                      Instrumento a calibrar
                    </h2>
                  </CardTitle>
                  <CardDescription>
                    Os dados usados na decisão ficam registrados com a
                    calibração.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Field className="gap-2">
                    <FieldLabel htmlFor="calibration-instrument">
                      Instrumento / TAG
                    </FieldLabel>
                    <NativeSelect
                      id="calibration-instrument"
                      value={instrumentId}
                      disabled={hasCarriedEvidence}
                      onChange={(event) => selectInstrument(event.target.value)}
                      required
                      className="w-full max-w-2xl [&>select]:h-11"
                    >
                      <NativeSelectOption value="">
                        Selecione um instrumento
                      </NativeSelectOption>
                      {instruments.map((item) => (
                        <NativeSelectOption key={item.id} value={item.id}>
                          {item.tag} · {item.description}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Field>
                  {instrument && (
                    <div className="grid gap-4 border-t pt-4">
                      <div>
                        <h3 className="font-mono font-semibold text-primary">
                          {instrument.tag}
                        </h3>
                        <p className="mt-1 break-words text-xs text-muted-foreground">
                          {instrument.description} · {instrument.manufacturer}{" "}
                          {instrument.model}
                        </p>
                      </div>
                      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 [&_dd]:break-words [&_dd]:font-medium [&_dt]:mb-1 [&_dt]:flex [&_dt]:items-center [&_dt]:gap-1.5 [&_dt]:text-xs [&_dt]:text-muted-foreground">
                        <div>
                          <dt>
                            <Waves size={11} aria-hidden="true" /> Faixa de
                            medição
                          </dt>
                          <dd>
                            {instrument.range_min} a {instrument.range_max}{" "}
                            {instrument.unit}
                          </dd>
                        </div>
                        <div>
                          <dt>
                            <Target size={11} aria-hidden="true" /> Tolerância
                          </dt>
                          <dd>± {instrument.tolerance}% do span</dd>
                        </div>
                        <div>
                          <dt>
                            <Gauge size={11} aria-hidden="true" /> Sinal de
                            saída
                          </dt>
                          <dd>{instrument.output_signal}</dd>
                        </div>
                        <div>
                          <dt>
                            <CalendarDays size={11} aria-hidden="true" />{" "}
                            Frequência
                          </dt>
                          <dd>{instrument.frequency_months} meses</dd>
                        </div>
                      </dl>
                    </div>
                  )}
                  {!instruments.length && (
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <Inbox aria-hidden="true" />
                        </EmptyMedia>
                        <EmptyTitle>
                          Cadastre um instrumento primeiro
                        </EmptyTitle>
                        <EmptyDescription>
                          O registro técnico será vinculado à TAG do
                          instrumento.
                        </EmptyDescription>
                      </EmptyHeader>
                      <EmptyContent>
                        <Button
                          render={
                            <Link
                              href={
                                workspaceUnitId
                                  ? "/instrumentos?unidade=" + workspaceUnitId
                                  : "/instrumentos"
                              }
                            />
                          }
                        >
                          Ir para instrumentos <ArrowRight aria-hidden="true" />
                        </Button>
                      </EmptyContent>
                    </Empty>
                  )}
                </CardContent>
              </Card>
              {instrument && (
                <>
                  {hasCarriedEvidence && (
                    <Alert role="note">
                      <AlertDescription>
                        As referências e leituras já vinculadas vieram do
                        inventário pessoal. Preencha os pontos restantes
                        manualmente.
                      </AlertDescription>
                    </Alert>
                  )}
                  {exceptionRequired && (
                    <Card className="px-4">
                      <Field className="gap-2">
                        <FieldLabel htmlFor="calibration-reference-exception">
                          Justificativa para autorizar o certificado vencido
                        </FieldLabel>
                        <Textarea
                          id="calibration-reference-exception"
                          required
                          minLength={10}
                          maxLength={1000}
                          value={exceptionReason}
                          onChange={(event) =>
                            setExceptionReason(event.target.value)
                          }
                        />
                        <p className="text-xs text-muted-foreground">
                          Ao salvar, sua conta será registrada como
                          autorizadora.
                        </p>
                      </Field>
                    </Card>
                  )}
                  <CalibrationMetadataFields
                    metadata={metadata}
                    setMetadata={setMetadata}
                    today={today}
                    procedureId={procedureId}
                    procedureChoices={compatibleProcedures}
                    onProcedureChange={selectProcedure}
                    referenceId={referenceId}
                    referenceChoices={compatibleReferences}
                    onReferenceChange={(id) => {
                      setReferenceId(id);
                      setExceptionReason("");
                    }}
                  />
                  <Card className="min-w-0 gap-0 px-4">
                    <CalibrationMeasurements
                      instrument={instrument}
                      points={points}
                      plan={plan}
                      phase={phase}
                      cycle={cycle}
                      onPhaseChange={setPhase}
                      onCycleChange={setCycle}
                      onPointChange={changePoint}
                      onAddPhase={addPhase}
                      onAddPoint={addPoint}
                    />
                    {!workspaceUnitId && (
                      <CalibrationAutomaticReadings
                        key={`${instrumentId}:${procedureId}:${draftIdentity?.id ?? ""}`}
                        points={points}
                        unit={instrument.unit}
                        onApply={applyAutomaticReadings}
                      />
                    )}
                    {!workspaceUnitId && draftIdentity?.version && !saved && (
                      <CalibrationMeasurementFile
                        key={
                          draftIdentity.id +
                          ":" +
                          instrumentId +
                          ":" +
                          procedureId
                        }
                        points={points}
                        unit={instrument.unit}
                        draftId={draftIdentity.id}
                        draftVersion={draftIdentity.version}
                        canConfirm={online && canConfirmMeasurementFile}
                        confirming={job === "import"}
                        onConfirm={importMeasurementFile}
                      />
                    )}
                  </Card>
                </>
              )}
            </FieldSet>
            {instrument && (
              <CalibrationDecisionPanel
                preview={preview}
                tolerance={instrument.tolerance}
                job={job}
                online={online}
                saved={saved}
                onSaveDraft={saveDraft}
                onReset={reset}
              />
            )}
          </form>
        </>
      )}
      {accountId && (
        <CalibrationOfflinePanel
          key={canWrite ? "operator" : "readonly"}
          accountId={accountId}
          workspaceUnitId={workspaceUnitId}
          allowed={canWrite}
          online={online}
          canCapture={Boolean(
            instrument && !job && !saved && !hasCarriedEvidence,
          )}
          capture={captureOfflineDraft}
          onRestore={restoreOfflineDraft}
          onSynced={acceptOfflineSync}
          labelInstrument={(id) =>
            instruments.find((item) => item.id === id)?.tag ??
            "Instrumento indisponível"
          }
        />
      )}
    </div>
  );
}
