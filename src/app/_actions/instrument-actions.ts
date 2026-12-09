"use server";

import { z } from "zod";
import {
  emptyToNull,
  instrumentInputSchema,
} from "@/app/(workspace)/instrumentos/_lib/instrument-schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ActionResult =
  | { status: "success"; message?: string }
  | { status: "error"; message: string };

const updateSchema = instrumentInputSchema.safeExtend({ id: z.uuid() });

async function getAuthenticatedClient() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  return error || !data.user ? null : supabase;
}

function toRow(input: z.infer<typeof instrumentInputSchema>) {
  return {
    tag: input.tag,
    description: input.description,
    manufacturer: input.manufacturer,
    model: input.model,
    serial_number: input.serial_number,
    location: input.location,
    area: input.area,
    variable: input.variable,
    range_min: input.range_min,
    range_max: input.range_max,
    unit: input.unit,
    output_signal: input.output_signal,
    tolerance: input.tolerance,
    frequency_months: input.frequency_months,
    technician: input.technician,
    last_calibration: emptyToNull(input.last_calibration),
    next_calibration: emptyToNull(input.next_calibration),
  };
}

export async function createInstrument(input: unknown): Promise<ActionResult> {
  const parsed = instrumentInputSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const supabase = await getAuthenticatedClient();
  if (!supabase) {
    return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  }

  const { error } = await supabase
    .from("instruments")
    .insert(toRow(parsed.data))
    .select("id")
    .single();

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

  const supabase = await getAuthenticatedClient();
  if (!supabase) {
    return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  }

  const { data, error } = await supabase
    .from("instruments")
    .update(toRow(parsed.data))
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();

  if (error) {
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

  const supabase = await getAuthenticatedClient();
  if (!supabase) {
    return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  }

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
