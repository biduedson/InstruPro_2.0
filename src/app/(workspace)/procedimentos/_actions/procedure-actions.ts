"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { RecordFormResult } from "@/components/shared/record-form";
import { getWorkspaceOperator } from "@/lib/workspace-access";
import { measurementPlanInputSchema } from "../_lib/measurement-plan";
import { budgetFormSchema } from "../_lib/uncertainty-budget";
import { createProcedureSchema, saveProcedureDraftSchema } from "../_lib/procedure-schema";

const editTarget = z.object({
  procedureId: z.uuid(),
  revisionId: z.uuid(),
  updatedAt: z.iso.datetime({ offset: true }),
});

function refreshProcedure(id: string): void {
  revalidatePath("/procedimentos");
  revalidatePath(`/procedimentos/${id}`);
}

export async function createCalibrationProcedure(_state: RecordFormResult, form: FormData): Promise<RecordFormResult> {
  const parsed = createProcedureSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const operator = await getWorkspaceOperator();
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;

  const { data, error } = await supabase.rpc("create_calibration_procedure", {
    procedure_code: parsed.data.code, initial_title: parsed.data.title,
  });
  if (error?.code === "23505") return { status: "error", message: "Já existe um procedimento com esse código." };
  const id = z.uuid().safeParse(data);
  if (error || !id.success) return { status: "error", message: "Não foi possível criar o procedimento." };
  refreshProcedure(id.data);
  redirect(`/procedimentos/${id.data}`);
}

export async function startCalibrationProcedureRevision(procedureId: string): Promise<RecordFormResult> {
  if (!z.uuid().safeParse(procedureId).success) return { status: "error", message: "Procedimento inválido." };
  const operator = await getWorkspaceOperator();
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;

  const { error } = await supabase.rpc("start_calibration_procedure_revision", { target_procedure: procedureId });
  if (error) return { status: "error", message: "Não foi possível abrir a revisão." };
  refreshProcedure(procedureId);
  return { status: "success", message: "Rascunho disponível para edição." };
}

export async function saveCalibrationProcedureDraft(
  procedureId: string, revisionId: string, updatedAt: string, _state: RecordFormResult, form: FormData,
): Promise<RecordFormResult> {
  const parsed = saveProcedureDraftSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const measurementPlan = measurementPlanInputSchema.safeParse({
    points: form.get("measurement_points"),
    cycles: form.getAll("measurement_cycles"),
    repetitions: form.get("measurement_repetitions"),
    phases: form.getAll("measurement_phases"),
  });
  if (!measurementPlan.success) return { status: "error", message: measurementPlan.error.issues[0]?.message ?? "Confira a configuração das medições." };
  const budgetField = form.get("uncertainty_budget");
  const budget = budgetField === null ? undefined : budgetFormSchema.safeParse(budgetField);
  if (budget && !budget.success) return { status: "error", message: budget.error.issues[0]?.message ?? "Confira o orçamento de incerteza." };
  const target = editTarget.safeParse({ procedureId, revisionId, updatedAt });
  if (!target.success) return { status: "error", message: "Revisão inválida." };
  const operator = await getWorkspaceOperator();
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;

  const { error } = await supabase.rpc("save_calibration_procedure_draft", {
    target_revision: target.data.revisionId, expected_updated_at: target.data.updatedAt, draft: { ...parsed.data, measurement_plan: measurementPlan.data, ...(budget && { uncertainty_budget: budget.data }) },
  });
  if (error?.message === "procedure_draft_changed") {
    return { status: "error", message: "O rascunho mudou desde que você abriu a ficha. Recarregue antes de editar." };
  }
  if (error?.message === "procedure_uncertainty_invalid") return { status: "error", message: "Confira os componentes e os fatores do orçamento." };
  if (error) return { status: "error", message: "Não foi possível salvar o rascunho." };
  refreshProcedure(procedureId);
  return { status: "success", message: "Rascunho salvo." };
}

export async function publishCalibrationProcedureRevision(
  procedureId: string, revisionId: string, updatedAt: string,
): Promise<RecordFormResult> {
  const target = editTarget.safeParse({ procedureId, revisionId, updatedAt });
  if (!target.success) return { status: "error", message: "Revisão inválida." };
  const operator = await getWorkspaceOperator();
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;

  const { error } = await supabase.rpc("publish_calibration_procedure_revision", {
    target_revision: target.data.revisionId, expected_updated_at: target.data.updatedAt,
  });
  if (error?.code === "42501") return { status: "error", message: "Somente um administrador pode publicar a revisão." };
  if (error?.code === "23514") return { status: "error", message: "Salve grandeza, unidade, faixa, método, critério e responsável antes de publicar." };
  if (error?.message === "procedure_draft_changed") {
    return { status: "error", message: "O rascunho mudou desde que você abriu a ficha. Recarregue antes de publicar." };
  }
  if (error) return { status: "error", message: "Não foi possível publicar a revisão." };
  refreshProcedure(procedureId);
  return { status: "success", message: "Revisão publicada." };
}
