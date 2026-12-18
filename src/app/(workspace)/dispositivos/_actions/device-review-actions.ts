"use server";

import { z } from "zod";
import { getWorkspaceOperator } from "@/lib/workspace-access";
import { deviceReadingSchema } from "@/lib/device-bridge/reading";
import { deviceReviewSchema, reviewDecisionSchema, stageResultSchema, type ReviewActionResult } from "../_lib/device-review";

function deviceReviewError(reason?: string): ReviewActionResult {
  const messages = new Map([
    ["device_review_auth", "Sua sessão expirou. Entre novamente."],
    ["device_review_draft_unavailable", "O rascunho não está disponível nesta conta."],
    ["device_review_unavailable", "A revisão desta leitura não está disponível."],
    ["device_review_already_linked", "Esta captura já está vinculada a outro rascunho."],
    ["device_review_invalid", "A captura não é compatível com este fluxo."],
    ["device_review_forbidden", "Você não tem permissão para revisar uma leitura nesta unidade."],
    ["device_review_stale", "O rascunho mudou. Atualize a bancada antes de escolher o ponto."],
    ["device_review_reason", "Informe o motivo da rejeição."],
  ]);
  return { status: "error", message: messages.get(reason ?? "") ?? "Não foi possível registrar a revisão da leitura." };
}

export async function stageDeviceReading(executionId: unknown, input: unknown, point?: unknown): Promise<ReviewActionResult> {
  const execution = z.uuid().safeParse(executionId);
  const parsed = deviceReadingSchema.safeParse(input);
  if (!execution.success || !parsed.success || parsed.data.target) {
    return { status: "error", message: "Selecione um rascunho e uma captura válida." };
  }
  const selection = z.object({ position: z.number().int().positive().max(2147483647), version: z.number().int().positive().max(2147483647) }).safeParse(point);
  const serial = parsed.data.transport === "web-serial";
  if (serial && !selection.success) return { status: "error", message: "Escolha um ponto disponível do rascunho." };
  const operator = await getWorkspaceOperator();
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;
  const safeCapture = { ...parsed.data, raw_payload: undefined };
  const { data, error } = await supabase.rpc("stage_device_reading", {
    target_execution: execution.data,
    capture: safeCapture,
    ...(serial && selection.success ? {
      target_position: selection.data.position,
      expected_version: selection.data.version,
    } : {}),
  });
  if (error) return deviceReviewError(error.message);
  const result = stageResultSchema.safeParse(data);
  return result.success ? { status: "success", ...result.data } : deviceReviewError();
}

export async function decideDeviceReading(input: unknown): Promise<ReviewActionResult> {
  const parsed = reviewDecisionSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Identifique a leitura e informe o motivo ao rejeitá-la." };
  const operator = await getWorkspaceOperator();
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;

  const { data, error } = await supabase.rpc("resolve_device_reading", {
    review_id: parsed.data.id,
    reject_reason: parsed.data.action === "reject" ? parsed.data.reason : null,
  }).single();
  if (error) return deviceReviewError(error.message);
  const result = deviceReviewSchema.safeParse(data);
  return result.success ? { status: "success", review: result.data, replayed: false } : deviceReviewError();
}
