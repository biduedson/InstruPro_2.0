"use server";

import { calibrationRecordColumns, persistedCalibrationSchema, type CalibrationRecord } from "@/app/(workspace)/calibracoes/_lib/calibration-record";

export type { CalibrationRecord } from "@/app/(workspace)/calibracoes/_lib/calibration-record";
import { revalidatePath } from "next/cache";
import { getOperationalDate } from "@/lib/operational-date";
import { hasCompletedProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getInstrumentOperator } from "@/app/(workspace)/instrumentos/_lib/instrument-access";
import { z } from "zod";
import { offlineDraftSchema, type OfflineSyncResult } from "@/app/(workspace)/calibracoes/_lib/offline-draft";
import { executionDraftIdentitySchema, executionDraftSchema, type ExecutionDraft } from "@/app/(workspace)/calibracoes/_lib/execution-draft";
import { getReferenceChoices } from "@/app/(workspace)/calibracoes/_lib/reference-choice-data";
import { getProcedureChoices } from "@/app/(workspace)/calibracoes/_lib/procedure-choice-data";
import type { ReferenceChoice } from "@/app/(workspace)/calibracoes/_lib/reference-choice";
import type { ProcedureChoice } from "@/app/(workspace)/calibracoes/_lib/procedure-choice";
import { calibrationDraftPayloadSchema, calibrationInputSchema } from "@/app/(workspace)/calibracoes/_lib/calibration-schema";

export type CalibrationActionResult =
  | { status: "success"; calibration: CalibrationRecord }
  | { status: "error"; message: string };

type DraftActionResult =
  | { status: "success"; draft: ExecutionDraft }
  | { status: "error"; message: string };

type OpenDraftActionResult =
  | { status: "success"; draft: ExecutionDraft; carriedChoices: {
    references: ReferenceChoice[] | null;
    procedures: ProcedureChoice[] | null;
  } | null }
  | { status: "error"; message: string };

function friendlyError(message: string, code: string | undefined): string {
  switch (message) {
    case "execution_draft_auth_required": return "Sua sessão expirou. Entre novamente.";
    case "execution_draft_invalid": return "O rascunho excede o limite de dados ou de leituras.";
    case "execution_draft_incomplete": return "Preencha os dados da execução e todas as leituras antes de concluir.";
    case "execution_draft_instrument_unavailable": return "O instrumento não está disponível nesta conta.";
    case "execution_draft_unavailable": return "Este rascunho não está mais disponível.";
    case "execution_draft_completed": return "Este rascunho já foi concluído. Consulte o histórico.";
    case "execution_draft_scope_changed": return "O escopo do instrumento mudou. Abra o inventário correto antes de salvar.";
    case "execution_draft_conflict": return "O rascunho mudou em outra sessão. Reabra a versão salva antes de continuar.";
    case "reference_certificate_unavailable": return "A revisão do certificado não está disponível nesta conta.";
    case "reference_certificate_invalidated": return "A revisão selecionada foi invalidada.";
    case "reference_authorization_required": return "Somente um administrador pode autorizar a exceção.";
    case "reference_reason_required": return "Justifique a exceção em 10 a 1.000 caracteres.";
    case "reference_exception_not_applicable": return "A exceção só pode ser usada para um certificado vencido.";
    case "reference_standard_inactive": return "O padrão precisa estar ativo.";
    case "reference_certificate_outside_validity": return "O certificado não está vigente na data de execução.";
    case "reference_certificate_incompatible_measurement": return "A grandeza e a unidade do certificado precisam corresponder às do instrumento.";
    case "reference_certificate_outside_range": return "O padrão e o certificado precisam cobrir toda a faixa do instrumento.";
    case "procedure_revision_unavailable": return "Selecione uma revisão publicada com plano de medições nesta conta.";
    case "procedure_revision_incompatible": return "A revisão precisa corresponder à grandeza e à unidade e cobrir toda a faixa do instrumento.";
    case "procedure_measurement_grid_mismatch": return "As leituras devem corresponder aos pontos, sentidos, fases e repetições da revisão.";
    case "unit_draft_personal_evidence_changed": return "Use os documentos e as leituras já vinculados a este rascunho. Para registrar outros dados, inicie uma nova calibração.";
    case "unit_calibration_requires_manual_documents": return "Informe o padrão, a rastreabilidade e o procedimento como texto nesta unidade.";
    case "unit_calibration_requires_manual_readings": return "Nesta unidade, registre as leituras manualmente.";
    case "reference_instrument_unavailable": return "O instrumento não está disponível nesta conta.";
  }
  if (code === "23505") return "O certificado gerado já existe. Tente registrar novamente.";
  if (code === "23503") return "O instrumento não foi encontrado ou não pertence à sua conta.";
  if (message.includes("Dados de calibração inválidos")) return "Os dados de calibração não passaram pela validação do banco.";
  if (message.includes("Medição inválida") || message.includes("Pontos padrão")) {
    return "As medições devem conter os cinco pontos ascendentes e descendentes de cada fase.";
  }
  if (message.includes("Medição não finita")) return "As medições precisam conter valores numéricos finitos.";
  if (message.includes("ao menos cinco pontos")) return "Informe os cinco pontos de cada ciclo antes de salvar.";
  return "Não foi possível registrar a calibração. Revise os dados e tente novamente.";
}

async function getAuthenticatedClient() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || !(await hasCompletedProfile(supabase, data.user.id))) return null;
  return supabase;
}

export async function saveCalibrationDraft(identity: unknown, input: unknown): Promise<DraftActionResult> {
  const draft = executionDraftIdentitySchema.safeParse(identity);
  const parsed = calibrationDraftPayloadSchema.safeParse(input);
  if (!draft.success || !parsed.success) {
    return { status: "error", message: "Revise os dados do rascunho. São permitidas até 100 leituras." };
  }

  const operator = await getInstrumentOperator({ instrumentId: parsed.data.instrument_id });
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;
  const { data, error } = await supabase.rpc("save_calibration_execution_draft", {
    target_draft: draft.data.id,
    expected_version: draft.data.version,
    draft_payload: parsed.data,
  }).single();
  if (error) return { status: "error", message: friendlyError(error.message, error.code) };
  const result = executionDraftSchema.safeParse(data);
  return result.success
    ? { status: "success", draft: result.data }
    : { status: "error", message: "O rascunho salvo está inválido." };
}

export async function syncOfflineCalibrationDraft(input: unknown): Promise<OfflineSyncResult> {
  const parsed = offlineDraftSchema.safeParse(input);
  if (!parsed.success) return { status: "review", message: "A cópia local do rascunho está inválida." };
  const supabase = await getAuthenticatedClient();
  if (!supabase) return { status: "session", message: "Entre novamente com a conta que salvou a cópia." };

  const { accountId, operationId, identity, payload } = parsed.data;
  const { data, error } = await supabase.rpc("sync_offline_calibration_draft", {
    expected_actor: accountId,
    operation_id: operationId,
    target_draft: identity.id,
    expected_version: identity.version,
    draft_payload: payload,
  });
  if (!error) {
    revalidatePath("/calibracoes");
    return { status: "synced", version: z.number().int().positive().parse(data) };
  }

  switch (error.message) {
    case "execution_draft_auth_required":
      return { status: "session", message: "Entre novamente com a conta que salvou a cópia." };
    case "execution_draft_instrument_unavailable":
    case "execution_draft_scope_changed":
    case "execution_draft_unavailable":
      return { status: "access", message: friendlyError(error.message, error.code) };
    case "offline_draft_requires_online_review":
    case "offline_operation_mismatch":
      return { status: "review", message: "Revise esta cópia e a versão do servidor antes de continuar." };
  }
  if (/^(execution_draft_|reference_|procedure_|unit_)/.test(error.message)) {
    return { status: "review", message: friendlyError(error.message, error.code) };
  }
  return { status: "retry", message: "Sincronização indisponível. A cópia continua pendente." };
}

export async function openCalibrationDraft(id: unknown, workspaceUnit: unknown): Promise<OpenDraftActionResult> {
  const parsed = z.uuid().safeParse(id);
  const scope = z.uuid().optional().safeParse(workspaceUnit);
  if (!parsed.success || !scope.success) return { status: "error", message: "Rascunho inválido." };
  const supabase = await getAuthenticatedClient();
  if (!supabase) return { status: "error", message: "Sua sessão expirou. Entre novamente." };

  const request = supabase.from("calibration_execution_drafts")
    .select("id, instrument_id, version, updated_at, payload, carried_personal_evidence")
    .eq("id", parsed.data)
    .is("calibration_id", null);
  const { data, error } = await (scope.data
    ? request.eq("workspace_unit_id", scope.data)
    : request.is("workspace_unit_id", null)).maybeSingle();
  const result = executionDraftSchema.safeParse(data);
  if (error || !result.success) {
    return { status: "error", message: "Este rascunho não está mais disponível neste inventário." };
  }

  const draft = result.data;
  if (!draft.carried_personal_evidence) return { status: "success", draft, carriedChoices: null };

  const { reference_certificate_id, procedure_revision_id } = draft.payload;
  const [references, procedures] = await Promise.all([
    reference_certificate_id ? getReferenceChoices(reference_certificate_id) : [],
    procedure_revision_id ? getProcedureChoices(procedure_revision_id) : [],
  ]);
  return { status: "success", draft, carriedChoices: { references, procedures } };
}

export async function createCalibration(identity: unknown, input: unknown): Promise<CalibrationActionResult> {
  const draft = executionDraftIdentitySchema.safeParse(identity);
  if (!draft.success) return { status: "error", message: "Rascunho inválido." };
  const parsed = calibrationInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Dados de calibração inválidos.",
    };
  }

  if (parsed.data.execution_date > getOperationalDate()) {
    return { status: "error", message: "A data de execução não pode estar no futuro." };
  }

  const operator = await getInstrumentOperator({ instrumentId: parsed.data.instrument_id });
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;

  const { data: calibrationId, error: finalizeError } = await supabase.rpc("finalize_calibration_execution", {
    target_draft: draft.data.id,
    expected_version: draft.data.version,
    draft_payload: parsed.data,
  });
  if (finalizeError) return { status: "error", message: friendlyError(finalizeError.message, finalizeError.code) };
  const id = z.uuid().safeParse(calibrationId);
  if (!id.success) return { status: "error", message: "O comprovante da calibração está inválido." };

  const { data, error } = await supabase.from("calibrations").select(calibrationRecordColumns).eq("id", id.data).single();

  if (error) {
    return { status: "error", message: friendlyError(error.message, error.code) };
  }

  const record = persistedCalibrationSchema.safeParse(data);
  if (!record.success) {
    return { status: "error", message: "O registro recebido do banco está inválido." };
  }

  if (record.data.review_state === "released") revalidatePath("/planejamento");

  if (parsed.data.workspace_unit_id && record.data.review_state === "released" && record.data.result === "Reprovado") {
    revalidatePath("/instrumentos");
    revalidatePath("/nao-conformidades");
  }

  return {
    status: "success",
    calibration: {
      ...record.data,
      execution_date: record.data.execution_date.slice(0, 10),
    },
  };
}
