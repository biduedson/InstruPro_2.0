"use server";

import { getWorkspaceOperator } from "@/lib/workspace-access";
import type { ExecutionDraft } from "../_lib/execution-draft";
import { measurementFileConfirmationSchema, measurementFileResultSchema } from "../_lib/measurement-file-confirmation";

type Result =
  | { status: "success"; count: number; draft: ExecutionDraft | null }
  | { status: "error"; message: string };

const MESSAGES: Record<string, string> = {
  measurement_import_unavailable: "Este rascunho não está mais disponível.",
  measurement_import_completed: "Esta calibração já foi concluída.",
  measurement_import_draft_changed: "A versão salva mudou. Reabra o rascunho e valide o arquivo novamente.",
  measurement_import_target_changed: "Um ponto está preenchido ou diverge da grade salva. Reabra o rascunho e valide o arquivo.",
  measurement_import_unit: "A unidade atual do instrumento diverge da planilha. Confira o instrumento e valide novamente.",
  measurement_import_batch_conflict: "O lote mudou. Valide a planilha novamente antes de confirmar.",
  measurement_import_invalid: "Confira as leituras e a data e hora da captura de cada linha.",
};

export async function confirmMeasurementFile(input: unknown): Promise<Result> {
  const parsed = measurementFileConfirmationSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: MESSAGES.measurement_import_invalid };

  const operator = await getWorkspaceOperator();
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;

  const batch = parsed.data;
  const { data, error } = await supabase.rpc("confirm_measurement_import", {
    target_draft: batch.draftId,
    expected_version: batch.expectedVersion,
    batch_id: batch.id,
    source_file: batch.fileName,
    source_sheet: batch.sheetName,
    source_unit: batch.unit,
    readings: batch.readings,
  });
  if (error && Object.hasOwn(MESSAGES, error.message)) {
    return { status: "error", message: MESSAGES[error.message] };
  }

  const result = measurementFileResultSchema.safeParse(data);
  if (error || !result.success) {
    return { status: "error", message: "Não foi possível conferir a confirmação. Repita o envio nesta tela para recuperar o resultado." };
  }
  return { status: "success", ...result.data };
}
