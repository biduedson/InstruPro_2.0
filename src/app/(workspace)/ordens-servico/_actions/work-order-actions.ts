"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { RecordFormResult } from "@/components/shared/record-form";
import { hasCompletedProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { WORK_ORDER_MAX_FILE_SIZE, workOrderAction, workOrderFileType, workOrderPriority } from "../_lib/work-order-schema";

const orderFields = z.object({
  instrument: z.uuid(),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(2000),
  priority: workOrderPriority,
  due: z.iso.date(),
});
const transitionFields = z.object({
  id: z.uuid(), version: z.number().int().positive(), action: workOrderAction,
  note: z.string().trim().max(2000), executor: z.uuid().nullable(), calibration: z.uuid().nullable(),
});
const errors: Record<string, string> = {
  work_order_forbidden: "Você não tem permissão para alterar esta ordem.",
  work_order_transition_forbidden: "Seu papel ou o estado da ordem não permite esta ação.",
  work_order_invalid_instrument: "Escolha um instrumento da unidade.",
  work_order_changed: "A ordem mudou. Atualize a página e tente novamente.",
  work_order_note_required: "Informe a justificativa ou o relato da execução.",
  work_order_invalid_executor: "Escolha um executor com acesso ativo de escrita na unidade.",
  work_order_invalid_calibration: "Escolha uma calibração liberada, do instrumento e executada por você.",
  work_order_invalid_file: "Envie um PDF, PNG ou JPEG válido, de até 2 MiB.",
  work_order_attachment_limit: "A ordem atingiu o limite de 10 anexos.",
};

function errorResult(message: string): RecordFormResult {
  return { status: "error", message };
}

async function getAuthenticatedClient() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || !(await hasCompletedProfile(supabase, data.user.id))) return null;
  return supabase;
}

export async function createWorkOrder(unitId: string, _previous: RecordFormResult, form: FormData): Promise<RecordFormResult> {
  const unit = z.uuid().safeParse(unitId);
  const fields = orderFields.safeParse(Object.fromEntries(form));
  if (!unit.success || !fields.success) return errorResult("Confira o título, a descrição, o instrumento, a prioridade e o prazo.");
  const supabase = await getAuthenticatedClient();
  if (!supabase) return errorResult("Entre novamente para criar a ordem.");
  const result = await supabase.rpc("create_work_order", {
    target_unit: unit.data, target_instrument: fields.data.instrument, order_title: fields.data.title,
    order_description: fields.data.description, order_priority: fields.data.priority, order_due_on: fields.data.due,
  });
  if (result.error) return errorResult(errors[result.error.message] ?? "Não foi possível criar a ordem de serviço.");
  const id = z.uuid().safeParse(result.data);
  if (!id.success) return errorResult("Não foi possível localizar a ordem criada.");
  revalidatePath("/ordens-servico");
  redirect("/ordens-servico/" + id.data);
}

export async function transitionWorkOrder(
  id: string, version: number, action: string, _previous: RecordFormResult, form: FormData,
): Promise<RecordFormResult> {
  const fields = transitionFields.safeParse({
    id, version, action, note: form.get("note") ?? "", executor: form.get("executor") || null, calibration: form.get("calibration") || null,
  });
  if (!fields.success) return errorResult("Confira os dados da ação.");
  const supabase = await getAuthenticatedClient();
  if (!supabase) return errorResult("Entre novamente para alterar a ordem.");
  const result = await supabase.rpc("transition_work_order", {
    target_order: fields.data.id, expected_version: fields.data.version, transition: fields.data.action,
    transition_note: fields.data.note, target_executor: fields.data.executor, target_calibration: fields.data.calibration,
  });
  if (result.error) return errorResult(result.error.code === "23505"
    ? "Esta calibração já está vinculada a outra ordem."
    : errors[result.error.message] ?? "Não foi possível registrar a ação.");
  revalidatePath("/ordens-servico");
  revalidatePath("/ordens-servico/" + fields.data.id);
  return { status: "success", message: "Ação registrada." };
}

export async function attachWorkOrderFile(id: string, _previous: RecordFormResult, form: FormData): Promise<RecordFormResult> {
  const order = z.uuid().safeParse(id);
  const file = form.get("file");
  if (!order.success || !(file instanceof File) || !workOrderFileType.safeParse(file.type).success
    || !file.size || file.size > WORK_ORDER_MAX_FILE_SIZE || !file.name.trim()
    || [...file.name].length > 160 || /[\x00-\x1f\x7f]/.test(file.name)) {
    return errorResult("Escolha um PDF, PNG ou JPEG de até 2 MiB, com nome de até 160 caracteres.");
  }
  const supabase = await getAuthenticatedClient();
  if (!supabase) return errorResult("Entre novamente para anexar o arquivo.");
  const result = await supabase.rpc("attach_work_order_file", {
    target_order: order.data, upload_name: file.name, upload_type: file.type,
    encoded_file: Buffer.from(await file.arrayBuffer()).toString("base64"),
  });
  if (result.error) return errorResult(errors[result.error.message] ?? "Não foi possível anexar o arquivo.");
  revalidatePath("/ordens-servico/" + order.data);
  return { status: "success", message: "Anexo registrado." };
}
