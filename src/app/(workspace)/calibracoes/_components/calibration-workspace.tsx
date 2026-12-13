"use client";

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
import { Plus, ArrowRight, CalendarDays, Gauge, Inbox, SlidersHorizontal, Target, Waves } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

type Props = {
  instruments: Instrument[];
  workspaceUnitId?: string;
  canWrite: boolean;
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
    instrumentId, points, phase, setPhase, cycle, setCycle, metadata, setMetadata,
    procedureId, referenceId, setReferenceId, exceptionReason, setExceptionReason,
    instrument, compatibleProcedures, compatibleReferences, plan, exceptionRequired, hasCarriedEvidence,
    captureOfflineDraft, restoreOfflineDraft, acceptOfflineSync,
    draftIdentity, job, notice, errorMessage, saved, preview, canConfirmMeasurementFile, importMeasurementFile,
    selectInstrument, selectProcedure, changePoint, applyAutomaticReadings, addPhase, addPoint, saveDraft, openDraft, submit, reset,
  } = useCalibrationExecution({ instruments, workspaceUnitId, referenceChoices, procedureChoices, canAuthorizeReferenceException, today, initialTag });

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">CALIBSYS</p>
          <h1>Calibrações</h1>
          <p className="dashboard-subtitle">Resultados rastreáveis, do primeiro ponto à decisão final.</p>
        </div>
        <div className="dashboard-heading-actions">
          <ReportExportButton report={calibrationReport} context={exportContext} label="Exportar histórico" workspaceUnitId={workspaceUnitId} />
        </div>
      </div>
      {loadError && <div className="dashboard-empty" role="alert">{loadError}</div>}
      {workspaceUnitId && (
        <p className="text-sm text-muted-foreground">
          {canWrite ? "Novas execuções usam leituras manuais. Rascunhos são visíveis apenas para quem os criou." : "Histórico da unidade disponível para consulta."}
        </p>
      )}
      {canWrite && (
        <>
          <CalibrationDraftList drafts={drafts} instruments={instruments} activeId={draftIdentity?.id} busy={!online || job !== null} onOpen={openDraft} />
          {notice && <p className="text-sm text-success" role="status">{notice}</p>}
          {errorMessage && <p className="rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-danger" role="alert">{errorMessage}</p>}
          <form onSubmit={submit} className="calibration-form-panel space-y-5">
            <div className="calibration-section-head">
              <h2>
                <SlidersHorizontal size={16} className="text-primary" aria-hidden="true" />
                {draftIdentity?.version && !saved ? "Rascunho de calibração" : "Nova calibração"}
              </h2>
              {draftIdentity?.version && !saved && <Button type="button" variant="outline" onClick={reset} disabled={job !== null}><Plus aria-hidden="true" /> Nova calibração</Button>}
            </div>

            <fieldset disabled={job !== null || Boolean(saved)} className="min-w-0 space-y-5">
              <section className="dashboard-panel">
                <div className="dashboard-panel-head">
                  <div>
                    <h2 className="flex items-center gap-2">
                      <Gauge size={16} className="text-primary" aria-hidden="true" />
                      Instrumento a calibrar
                    </h2>
                    <p>O registro mantém um snapshot independente dos dados usados na decisão.</p>
                  </div>
                </div>
                <label htmlFor="calibration-instrument" className="calibration-field-label">Instrumento / TAG</label>
                <select id="calibration-instrument" value={instrumentId} disabled={hasCarriedEvidence} onChange={(event) => selectInstrument(event.target.value)} required className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring">
                  <option value="">Selecione um instrumento</option>
                  {instruments.map((item) => <option key={item.id} value={item.id}>{item.tag} · {item.description}</option>)}
                </select>
                {instrument && (
                  <div className="calibration-instrument-summary">
                    <div>
                      <h3 className="calibration-tag">{instrument.tag}</h3>
                      <p className="calibration-instrument-desc">{instrument.description} · {instrument.manufacturer} {instrument.model}</p>
                    </div>
                    <dl className="calibration-summary-meta">
                      <div>
                        <dt><Waves size={11} aria-hidden="true" /> Faixa de medição</dt>
                        <dd>{instrument.range_min} a {instrument.range_max} {instrument.unit}</dd>
                      </div>
                      <div>
                        <dt><Target size={11} aria-hidden="true" /> Tolerância</dt>
                        <dd>± {instrument.tolerance}% do span</dd>
                      </div>
                      <div>
                        <dt><Gauge size={11} aria-hidden="true" /> Sinal de saída</dt>
                        <dd>{instrument.output_signal}</dd>
                      </div>
                      <div>
                        <dt><CalendarDays size={11} aria-hidden="true" /> Frequência</dt>
                        <dd>{instrument.frequency_months} meses</dd>
                      </div>
                    </dl>
                  </div>
                )}
                {!instruments.length && (
                  <div className="dashboard-empty">
                    <Inbox size={35} className="mx-auto mb-3 text-primary" aria-hidden="true" />
                    <h3 className="text-base font-semibold text-foreground">Cadastre um instrumento primeiro</h3>
                    <p className="mt-2">O registro técnico será vinculado à TAG do instrumento.</p>
                    <div className="mt-4 flex justify-center">
                      <Button render={<Link href={workspaceUnitId ? "/instrumentos?unidade=" + workspaceUnitId : "/instrumentos"} />}>
                        Ir para instrumentos <ArrowRight aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                )}
              </section>
              {instrument && <>
                {hasCarriedEvidence && (
                  <p className="dashboard-panel text-sm text-muted-foreground">
                    As referências e leituras já vinculadas vieram do inventário pessoal. Preencha os pontos restantes manualmente.
                  </p>
                )}
                {exceptionRequired && (
                  <div className="dashboard-panel space-y-2">
                    <label htmlFor="calibration-reference-exception" className="block text-sm font-medium">
                      Justificativa para autorizar o certificado vencido
                    </label>
                    <textarea id="calibration-reference-exception" required minLength={10} maxLength={1000}
                      value={exceptionReason} onChange={(event) => setExceptionReason(event.target.value)}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" />
                    <p className="text-xs text-muted-foreground">Ao salvar, sua conta será registrada como autorizadora.</p>
                  </div>
                )}
                <CalibrationMetadataFields metadata={metadata} setMetadata={setMetadata} today={today}
                  procedureId={procedureId} procedureChoices={compatibleProcedures} onProcedureChange={selectProcedure}
                  referenceId={referenceId} referenceChoices={compatibleReferences} onReferenceChange={(id) => {
                    setReferenceId(id);
                    setExceptionReason("");
                  }} />
                <section className="dashboard-panel">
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
                  {!workspaceUnitId && <CalibrationAutomaticReadings
                    key={`${instrumentId}:${procedureId}:${draftIdentity?.id ?? ""}`}
                    points={points}
                    unit={instrument.unit}
                    onApply={applyAutomaticReadings}
                  />}
                  {!workspaceUnitId && draftIdentity?.version && !saved && (
                    <CalibrationMeasurementFile key={draftIdentity.id + ":" + instrumentId + ":" + procedureId}
                      points={points} unit={instrument.unit} draftId={draftIdentity.id} draftVersion={draftIdentity.version}
                      canConfirm={online && canConfirmMeasurementFile} confirming={job === "import"} onConfirm={importMeasurementFile} />
                  )}
                </section>
              </>}
            </fieldset>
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
      {accountId && <CalibrationOfflinePanel
        key={canWrite ? "operator" : "readonly"}
        accountId={accountId}
        workspaceUnitId={workspaceUnitId}
        allowed={canWrite}
        online={online}
        canCapture={Boolean(instrument && !job && !saved && !hasCarriedEvidence)}
        capture={captureOfflineDraft}
        onRestore={restoreOfflineDraft}
        onSynced={acceptOfflineSync}
        labelInstrument={(id) => instruments.find((item) => item.id === id)?.tag ?? "Instrumento indisponível"}
      />}
      <CalibrationHistory calibrations={calibrations} instruments={instruments} workspaceUnitId={workspaceUnitId} />
    </div>
  );
}
