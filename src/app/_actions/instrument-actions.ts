"use server";

import { z } from "zod";
import { instrumentInputSchema } from "@/app/(workspace)/instrumentos/_lib/instrument-schema";
import { toInstrumentRow } from "@/app/(workspace)/instrumentos/_lib/instrument-row";
import { getInstrumentOperator } from "@/app/(workspace)/instrumentos/_lib/instrument-access";

export type ActionResult =
  | { status: "success"; message?: string }
  | { status: "error"; message: string };

const createSchema = instrumentInputSchema.safeExtend({ workspaceUnitId: z.uuid().optional() });
const updateSchema = instrumentInputSchema.safeExtend({ id: z.uuid() });

export async function createInstrument(input: unknown): Promise<ActionResult> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const workspaceUnitId = parsed.data.workspaceUnitId ?? null;
  const operator = await getInstrumentOperator({ workspaceUnitId });
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;

  const { error } = await supabase
    .from("instruments")
    .insert({ ...toInstrumentRow(parsed.data), workspace_unit_id: workspaceUnitId })
    .select("id")
    .single();

  if (error?.code === "23505") return { status: "error", message: "Esta TAG já existe no inventário selecionado." };
  if (error) {
    return { status: "error", message: "Não foi possível cadastrar o instrumento." };
  }

  return { status: "success", message: "Instrumento cadastrado." };
}

export async function updateInstrument(input: unknown): Promise<ActionResult> {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const operator = await getInstrumentOperator({ instrumentId: parsed.data.id });
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;

  const { data, error } = await supabase
    .from("instruments")
    .update(toInstrumentRow(parsed.data))
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();

  if (error?.code === "23505") return { status: "error", message: "Esta TAG já existe no inventário selecionado." };
  if (error) {
    if (error.message === "instrument_has_open_nonconformity") {
      return { status: "error", message: "O instrumento fica bloqueado enquanto houver não conformidade em aberto." };
    }
    return { status: "error", message: "Não foi possível atualizar o instrumento." };
  }
  if (!data) {
    return { status: "error", message: "Instrumento não encontrado." };
  }

  return { status: "success", message: "Instrumento atualizado." };
}

export async function deleteInstrument(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: "ID inválido." };
  }

  const operator = await getInstrumentOperator({ instrumentId: parsed.data.id });
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;

  const { data, error } = await supabase
    .from("instruments")
    .delete()
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return { status: "error", message: "Não foi possível excluir o instrumento." };
  }
  if (!data) {
    return { status: "error", message: "Instrumento não encontrado." };
  }

  return { status: "success", message: "Instrumento excluído." };
}

const maintenanceSchema = z.object({
  instrumentId: z.uuid(),
  note: z.string().trim().min(1, "Descreva a manutenção.").max(1000, "Use até 1.000 caracteres."),
});

export async function recordInstrumentMaintenance(input: unknown): Promise<ActionResult> {
  const parsed = maintenanceSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const operator = await getInstrumentOperator({ instrumentId: parsed.data.instrumentId });
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;

  const { error } = await supabase.rpc("record_instrument_maintenance", {
    target_instrument: parsed.data.instrumentId,
    maintenance_note: parsed.data.note,
  });
  if (error) {
    return { status: "error", message: "Não foi possível registrar a manutenção." };
  }
  return { status: "success", message: "Manutenção registrada." };
}
