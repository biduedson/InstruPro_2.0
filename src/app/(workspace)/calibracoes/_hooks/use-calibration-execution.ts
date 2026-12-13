"use client";

import { useRef, useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import { createCalibration, openCalibrationDraft, saveCalibrationDraft, type CalibrationRecord } from "@/app/_actions/calibration-actions";
import type { Instrument } from "@/types/calibration";
import { matchesProcedure, type ProcedureChoice } from "../_lib/procedure-choice";
import { matchesCalibration, type ReferenceChoice } from "../_lib/reference-choice";
import { confirmMeasurementFile } from "../_actions/confirm-measurement-file";
import type { MeasurementFileConfirmation } from "../_lib/measurement-file-confirmation";
import type { AutomaticReadingMatch } from "../_lib/calibration-automatic-readings";
import type { OfflineDraft } from "../_lib/offline-draft";
import type { ExecutionDraftIdentity } from "../_lib/execution-draft";
import {
  calibrationDraftPayloadSchema,
  createCalibrationPoints,
  createProcedureCalibrationPoints,
  evaluateCalibrationPreview,
  getCalibrationMetadata,
  type CalibrationDraftPayload,
  type CalibrationDraftPoint,
  type CalibrationMetadata,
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

type Options = {
  instruments: Instrument[];
  workspaceUnitId?: string;
  referenceChoices: ReferenceChoice[] | null;
  procedureChoices: ProcedureChoice[] | null;
  canAuthorizeReferenceException: boolean;
  today: string;
  initialTag: string;
};

export function useCalibrationExecution({
  instruments, workspaceUnitId, referenceChoices, procedureChoices, canAuthorizeReferenceException, today, initialTag,
}: Options) {
  const router = useRouter();
  const initialInstrument = instruments.find((instrument) => instrument.tag === initialTag);
  const [instrumentId, setInstrumentId] = useState(initialInstrument?.id ?? "");
  const [points, setPoints] = useState<CalibrationDraftPoint[]>(() =>
    initialInstrument ? createCalibrationPoints(initialInstrument, "As Found") : [],
  );
  const [phase, setPhase] = useState<CalibrationDraftPoint["phase"]>("As Found");
  const [cycle, setCycle] = useState<CalibrationDraftPoint["cycle"]>("Ascendente");
  const [metadata, setMetadata] = useState<CalibrationMetadata>(() => emptyMetadata(today));
  const [procedureId, setProcedureId] = useState("");
  const [referenceId, setReferenceId] = useState("");
  const [exceptionReason, setExceptionReason] = useState("");
  const [job, setJob] = useState<"save" | "open" | "finalize" | "import" | null>(null);
  const operation = useRef(false);
  const [draftIdentity, setDraftIdentity] = useState<ExecutionDraftIdentity | null>(null);
  const [storedPayload, setStoredPayload] = useState<CalibrationDraftPayload | null>(null);
  const [carriedChoices, setCarriedChoices] = useState<{
    references: ReferenceChoice[] | null;
    procedures: ProcedureChoice[] | null;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState<CalibrationRecord | null>(null);
  const instrument = instruments.find((item) => item.id === instrumentId);
  const compatibleReferences = (carriedChoices ? carriedChoices.references : referenceChoices)?.filter(
    (choice) => instrument && matchesCalibration(choice, instrument, metadata.execution_date, canAuthorizeReferenceException),
  ) ?? null;
  const selectedReference = compatibleReferences?.find((choice) => choice.id === referenceId);
  const exceptionRequired = Boolean(selectedReference && metadata.execution_date > selectedReference.valid_until);
  const compatibleProcedures = (carriedChoices ? carriedChoices.procedures : procedureChoices)
    ?.filter((choice) => instrument && matchesProcedure(choice, instrument)) ?? null;
  const plan = compatibleProcedures?.find((choice) => choice.id === procedureId)?.measurement_plan;
  const hasReadings = points.some((point) => point.indicated !== null || point.uncertainty !== null || point.signal !== null);
  const measurementsComplete = points.length > 0 && points.every(isComplete);
  const preview = instrument && measurementsComplete ? evaluateCalibrationPreview(points.filter(isComplete), instrument, plan) : null;

  function selectInstrument(id: string) {
    if (carriedChoices) return;
    if (hasReadings && !window.confirm("Trocar o instrumento limpa as leituras deste formulário. Continuar?")) return;
    const selected = instruments.find((item) => item.id === id);
    setInstrumentId(id);
    setProcedureId("");
    setReferenceId("");
    setExceptionReason("");
    setPoints(selected ? createCalibrationPoints(selected, "As Found") : []);
    setPhase("As Found");
    setCycle("Ascendente");
    setSaved(null);
  }

  function selectProcedure(id: string) {
    if (!instrument || id === procedureId) return;
    if (hasReadings && !window.confirm("Trocar o procedimento descarta as medições não salvas. Continuar?")) return;
    const nextPlan = compatibleProcedures?.find((choice) => choice.id === id)?.measurement_plan;
    setProcedureId(id);
    setPoints(nextPlan ? createProcedureCalibrationPoints(instrument, nextPlan) : createCalibrationPoints(instrument, "As Found"));
    setPhase(nextPlan?.phases[0] ?? "As Found");
    setCycle(nextPlan?.cycles[0] ?? "Ascendente");
    setSaved(null);
    setErrorMessage(null);
  }

  function changePoint(index: number, key: "indicated" | "uncertainty" | "signal", value: string) {
    setPoints((current) => current.map((point, pointIndex) => {
      if (pointIndex !== index) return point;
      const numeric = value === "" ? null : Number(value);
      return key === "indicated"
        ? { ...point, indicated: numeric, indication_origin: undefined }
        : { ...point, [key]: numeric };
    }));
    setSaved(null);
  }

  function applyAutomaticReadings(matches: AutomaticReadingMatch[]) {
    const indexed = new Map(matches.map((match) => [match.index, match]));
    setPoints((current) => current.map((point, index) => {
      const match = indexed.get(index);
      return match ? { ...point, indicated: match.indicated, indication_origin: match.origin } : point;
    }));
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

  function currentPayload() {
    return {
      ...metadata,
      instrument_id: instrumentId,
      workspace_unit_id: workspaceUnitId,
      procedure_revision_id: procedureId || undefined,
      reference_certificate_id: referenceId || undefined,
      reference_exception_reason: exceptionReason || undefined,
      points,
    };
  }

  function hasUnsavedChanges() {
    if (!storedPayload) {
      return hasReadings || referenceId !== "" || procedureId !== "" || JSON.stringify(metadata) !== JSON.stringify(emptyMetadata(today));
    }
    const payload = calibrationDraftPayloadSchema.safeParse(currentPayload());
    return !payload.success || JSON.stringify(payload.data) !== JSON.stringify(storedPayload);
  }

  const canConfirmMeasurementFile = Boolean(draftIdentity?.version && storedPayload && !hasUnsavedChanges());

  function mayLeaveForm() {
    return !instrument || Boolean(saved) || !hasUnsavedChanges() || window.confirm("Descartar as alterações que ainda não foram salvas?");
  }

  function startJob(nextJob: NonNullable<typeof job>) {
    if (operation.current) return false;
    operation.current = true;
    setJob(nextJob);
    setNotice(null);
    setErrorMessage(null);
    return true;
  }

  function finishJob() {
    operation.current = false;
    setJob(null);
  }

  function ensureIdentity() {
    if (draftIdentity) return draftIdentity;
    const identity: ExecutionDraftIdentity = { id: crypto.randomUUID(), version: null };
    setDraftIdentity(identity);
    return identity;
  }

  async function saveDraft() {
    if (!navigator.onLine || !instrument || saved || !startJob("save")) return;
    try {
      const result = await saveCalibrationDraft(ensureIdentity(), currentPayload());
      if (result.status === "error") {
        setErrorMessage(result.message);
        return;
      }
      setDraftIdentity({ id: result.draft.id, version: result.draft.version });
      setStoredPayload(result.draft.payload);
      setNotice("Rascunho salvo. Você pode retomá-lo depois.");
      router.refresh();
    } catch {
      setErrorMessage("Não foi possível salvar o rascunho. Tente novamente.");
    } finally {
      finishJob();
    }
  }

  function captureOfflineDraft(): Pick<OfflineDraft, "identity" | "payload"> | null {
    if (operation.current || saved || carriedChoices) return null;
    const parsed = calibrationDraftPayloadSchema.safeParse(currentPayload());
    return parsed.success ? { identity: ensureIdentity(), payload: parsed.data } : null;
  }

  function loadDraftPayload(payload: CalibrationDraftPayload) {
    setInstrumentId(payload.instrument_id);
    setMetadata(getCalibrationMetadata(payload));
    setProcedureId(payload.procedure_revision_id ?? "");
    setReferenceId(payload.reference_certificate_id ?? "");
    setExceptionReason(payload.reference_exception_reason ?? "");
    setPoints(payload.points);
    setPhase(payload.points[0]?.phase ?? "As Found");
    setCycle(payload.points[0]?.cycle ?? "Ascendente");
    setSaved(null);
  }

  function restoreOfflineDraft(draft: OfflineDraft, asNew: boolean): boolean {
    if (operation.current || !mayLeaveForm()) return false;
    if (!instruments.some((item) => item.id === draft.payload.instrument_id)) {
      setErrorMessage("Este instrumento não está disponível no inventário atual.");
      return false;
    }
    if (asNew && !window.confirm("Abrir a cópia como nova execução para revisão? A versão do servidor será preservada.")) return false;
    setCarriedChoices(null);
    setDraftIdentity(asNew ? null : draft.identity);
    setStoredPayload(null);
    setErrorMessage(null);
    loadDraftPayload(draft.payload);
    return true;
  }

  function acceptOfflineSync() {
    router.refresh();
  }

  async function openDraft(id: string) {
    if (!navigator.onLine || operation.current || !mayLeaveForm() || !startJob("open")) return;
    try {
      const result = await openCalibrationDraft(id, workspaceUnitId);
      if (result.status === "error") {
        setErrorMessage(result.message);
        return;
      }
      const { draft } = result;
      const { payload } = draft;
      setCarriedChoices(result.carriedChoices);
      setDraftIdentity({ id: draft.id, version: draft.version });
      setStoredPayload(payload);
      loadDraftPayload(payload);
      setNotice("Rascunho aberto.");
    } catch {
      setErrorMessage("Não foi possível abrir o rascunho. Tente novamente.");
    } finally {
      finishJob();
    }
  }

  async function importMeasurementFile(batch: MeasurementFileConfirmation): Promise<boolean> {
    if (!navigator.onLine || !canConfirmMeasurementFile || batch.draftId !== draftIdentity?.id || batch.expectedVersion !== draftIdentity.version ||
        !startJob("import")) return false;
    try {
      const result = await confirmMeasurementFile(batch);
      if (result.status === "error") {
        setErrorMessage(result.message);
        return false;
      }
      if (result.draft) {
        setDraftIdentity({ id: result.draft.id, version: result.draft.version });
        setStoredPayload(result.draft.payload);
        setPoints(result.draft.payload.points);
        setNotice(result.count === 1 ? "1 indicação importada no rascunho." : result.count + " indicações importadas no rascunho.");
      } else {
        setNotice("Este lote já foi confirmado. Reabra o rascunho para consultar a versão atual.");
      }
      router.refresh();
      return true;
    } catch {
      setErrorMessage("Falha de comunicação. Repita a confirmação nesta tela para recuperar o resultado.");
      return false;
    } finally {
      finishJob();
    }
  }

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!navigator.onLine || operation.current || saved) return;
    if (procedureId && !plan) {
      setErrorMessage("Selecione uma revisão disponível e compatível com o instrumento.");
      return;
    }
    if (!instrument || !preview) {
      setErrorMessage("Preencha todas as leituras previstas antes de concluir.");
      return;
    }
    if (referenceId && !selectedReference) {
      setErrorMessage("Selecione um certificado de referência compatível com o instrumento e a data.");
      return;
    }
    if (!startJob("finalize")) return;
    try {
      const result = await createCalibration(ensureIdentity(), {
        ...currentPayload(),
        reference_exception_reason: exceptionRequired ? exceptionReason : undefined,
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
      finishJob();
    }
  }

  function reset() {
    if (operation.current || !mayLeaveForm()) return;
    setDraftIdentity(null);
    setStoredPayload(null);
    setCarriedChoices(null);
    setNotice(null);
    setInstrumentId("");
    setPoints([]);
    setPhase("As Found");
    setCycle("Ascendente");
    setMetadata(emptyMetadata(today));
    setReferenceId("");
    setProcedureId("");
    setExceptionReason("");
    setSaved(null);
    setErrorMessage(null);
  }

  return {
    instrumentId, points, phase, setPhase, cycle, setCycle, metadata, setMetadata,
    procedureId, referenceId, setReferenceId, exceptionReason, setExceptionReason,
    instrument, compatibleProcedures, compatibleReferences, plan, exceptionRequired,
    hasCarriedEvidence: carriedChoices !== null,
    captureOfflineDraft, restoreOfflineDraft, acceptOfflineSync,
    draftIdentity, job, notice, errorMessage, saved, preview, canConfirmMeasurementFile, importMeasurementFile,
    selectInstrument, selectProcedure, changePoint, applyAutomaticReadings, addPhase, addPoint, saveDraft, openDraft, submit, reset,
  };
}

function isComplete(point: CalibrationDraftPoint): point is CalibrationDraftPoint & { indicated: number; uncertainty: number } {
  return point.indicated !== null && Number.isFinite(point.indicated) && point.uncertainty !== null && Number.isFinite(point.uncertainty) && point.uncertainty >= 0;
}
