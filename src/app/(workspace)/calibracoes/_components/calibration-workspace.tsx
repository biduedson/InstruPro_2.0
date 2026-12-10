"use client";

import { useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import { createCalibration, type CalibrationRecord } from "@/app/_actions/calibration-actions";
import type { Instrument } from "@/types/calibration";
import { CalibrationHistory } from "./calibration-history";
import { CalibrationMeasurements } from "./calibration-measurements";
import { CalibrationMetadataFields, type CalibrationMetadata } from "./calibration-metadata-fields";
import { CalibrationDecisionPanel } from "./calibration-decision-panel";
import { ReportExportButton } from "@/components/shared/report-export-button";
import type { ExportContext } from "@/app/(workspace)/relatorios/_lib/report-export";
import type { ReportDefinition } from "@/app/(workspace)/relatorios/_lib/report-model";
import { ArrowRight, CalendarDays, Gauge, Inbox, SlidersHorizontal, Target, Waves } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  createCalibrationPoints,
  evaluateCalibrationPreview,
  type CalibrationDraftPoint,
} from "../_lib/calibration-schema";

const emptyMetadata = (today: string): CalibrationMetadata => ({
  execution_date: today,
  technician: "",
  company: "",
  client: "",
  standard: "",
  traceability: "",
  procedure: "Comparação direta — cinco pontos, ciclos ascendente e descendente",
  ambient_temperature: "",
  humidity: "",
  observations: "",
});

type Props = {
  instruments: Instrument[];
  calibrations: CalibrationRecord[];
  today: string;
  initialTag: string;
  loadError: string | null;
  calibrationReport: ReportDefinition;
  exportContext: ExportContext;
};

export function CalibrationWorkspace({
  instruments,
  calibrations,
  today,
  initialTag,
  loadError,
  calibrationReport,
  exportContext,
}: Props) {
  const router = useRouter();
  const initialInstrument = instruments.find((instrument) => instrument.tag === initialTag);
  const [instrumentId, setInstrumentId] = useState(initialInstrument?.id ?? "");
  const [points, setPoints] = useState<CalibrationDraftPoint[]>(() =>
    initialInstrument ? createCalibrationPoints(initialInstrument, "As Found") : [],
  );
  const [phase, setPhase] = useState<CalibrationDraftPoint["phase"]>("As Found");
  const [cycle, setCycle] = useState<CalibrationDraftPoint["cycle"]>("Ascendente");
  const [metadata, setMetadata] = useState<CalibrationMetadata>(() => emptyMetadata(today));
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState<CalibrationRecord | null>(null);
  const instrument = instruments.find((item) => item.id === instrumentId);
  const measurementsComplete = points.length > 0 && points.every(isComplete);
  const preview = instrument && measurementsComplete ? evaluateCalibrationPreview(points.filter(isComplete), instrument) : null;

  function selectInstrument(id: string) {
    if (points.some((point) => point.indicated !== null || point.uncertainty !== null || point.signal !== null) && !window.confirm("Trocar o instrumento descarta as medições não salvas. Continuar?")) return;
    const selected = instruments.find((item) => item.id === id);
    setInstrumentId(id);
    setPoints(selected ? createCalibrationPoints(selected, "As Found") : []);
    setPhase("As Found");
    setCycle("Ascendente");
    setSaved(null);
  }

  function changePoint(index: number, key: "indicated" | "uncertainty" | "signal", value: string) {
    setPoints((current) => current.map((point, pointIndex) => {
      if (pointIndex !== index) return point;
      const numeric = value === "" ? null : Number(value);
      return { ...point, [key]: numeric };
    }));
    setSaved(null);
  }

  function addPhase() {
    if (!instrument || points.some((point) => point.phase === "As Left")) return;
    setPoints((current) => [...current, ...createCalibrationPoints(instrument, "As Left")]);
    setPhase("As Left");
    setCycle("Ascendente");
  }

  function addPoint(percent: number) {
    if (!instrument || !Number.isFinite(percent) || percent < 0 || percent > 100) {
      setErrorMessage("Informe um ponto adicional entre 0% e 100%.");
      return;
    }
    const reference = instrument.range_min + (instrument.range_max - instrument.range_min) * percent / 100;
    if (points.some((point) => point.phase === phase && Math.abs(point.reference - reference) < 0.000001)) {
      setErrorMessage("Este ponto já foi adicionado nesta fase.");
      return;
    }
    setPoints((current) => [...current, ...(["Ascendente", "Descendente"] as const).map((currentCycle) => ({
      reference,
      indicated: null,
      uncertainty: null,
      phase,
      cycle: currentCycle,
      signal: null,
    }))]);
    setErrorMessage(null);
  }

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!instrument || !preview) {
      setErrorMessage("Preencha todos os pontos ascendentes e descendentes antes de salvar.");
      return;
    }
    setErrorMessage(null);
    setIsSaving(true);
    try {
      const result = await createCalibration({
        ...metadata,
        instrument_id: instrument.id,
        points: points.filter(isComplete),
      });
      if (result.status === "error") {
        setErrorMessage(result.message);
        return;
      }
      setSaved(result.calibration);
      router.refresh();
    } catch {
      setErrorMessage("Não foi possível registrar a calibração. Tente novamente.");
    } finally {
      setIsSaving(false);
    }
  }

  function reset() {
    setInstrumentId("");
    setPoints([]);
    setPhase("As Found");
    setCycle("Ascendente");
    setMetadata(emptyMetadata(today));
    setSaved(null);
    setErrorMessage(null);
  }

  return (
    <div className="dashboard-page">
      <div className="dashboard-page-heading">
        <div>
          <p className="dashboard-eyebrow">CALIBSYS</p>
          <h1>Calibrações</h1>
          <p className="dashboard-subtitle">Resultados rastreáveis, do primeiro ponto à decisão final.</p>
        </div>
        <div className="dashboard-heading-actions">
          <ReportExportButton report={calibrationReport} context={exportContext} label="Exportar histórico" />
        </div>
      </div>
      {loadError && <div className="dashboard-empty" role="alert">{loadError}</div>}
      <form onSubmit={submit} className="calibration-form-panel space-y-5">
        <div className="calibration-section-head">
          <h2>
            <SlidersHorizontal size={16} className="text-primary" aria-hidden="true" />
            Nova calibração
          </h2>
          <span className="calibration-step">01 / Identificação do instrumento</span>
        </div>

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
          <select id="calibration-instrument" value={instrumentId} onChange={(event) => selectInstrument(event.target.value)} required className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring">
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
                <Button render={<Link href="/instrumentos" />}>
                  Ir para instrumentos <ArrowRight aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </section>
        {instrument && <>
          <CalibrationMetadataFields metadata={metadata} setMetadata={setMetadata} today={today} />
          <section className="dashboard-panel">
            <CalibrationMeasurements
              instrument={instrument}
              points={points}
              phase={phase}
              cycle={cycle}
              onPhaseChange={setPhase}
              onCycleChange={setCycle}
              onPointChange={changePoint}
              onAddPhase={addPhase}
              onAddPoint={addPoint}
            />
          </section>
          <CalibrationDecisionPanel
            preview={preview}
            tolerance={instrument.tolerance}
            isSaving={isSaving}
            errorMessage={errorMessage}
            saved={saved}
            onReset={reset}
          />
        </>}
      </form>
      <CalibrationHistory calibrations={calibrations} instruments={instruments} />
    </div>
  );
}

function isComplete(point: CalibrationDraftPoint): point is CalibrationDraftPoint & { indicated: number; uncertainty: number } {
  return point.indicated !== null && Number.isFinite(point.indicated) && point.uncertainty !== null && Number.isFinite(point.uncertainty) && point.uncertainty >= 0;
}
