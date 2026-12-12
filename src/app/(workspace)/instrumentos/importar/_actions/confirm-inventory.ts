"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getWorkspaceOperator } from "@/lib/workspace-access";
import { toInstrumentRow } from "../../_lib/instrument-row";
import { instrumentInputSchema } from "../../_lib/instrument-schema";
import { inventoryOutcomesSchema, type InventoryOutcome } from "../_lib/inventory-receipt";

const batchSchema = z.strictObject({
  id: z.uuid(),
  rows: z.array(z.strictObject({
    line: z.number().int().min(2).max(2147483647),
    tag: z.string(),
    instrument: z.unknown(),
  })).min(1).max(500),
});

const importInstrumentSchema = instrumentInputSchema.safeExtend({
  last_calibration: z.iso.date().or(z.literal("")).optional(),
  next_calibration: z.iso.date().or(z.literal("")).optional(),
});

type Result =
  | { status: "success"; id: string; outcomes: InventoryOutcome[] }
  | { status: "error"; message: string };

export async function confirmInventory(input: unknown): Promise<Result> {
  const operator = await getWorkspaceOperator();
  if (operator.status === "denied") return { status: "error", message: operator.message };
  const { supabase } = operator;

  const parsed = batchSchema.safeParse(input);
  if (!parsed.success || new Set(parsed.data.rows.map((row) => row.line)).size !== parsed.data.rows.length) {
    return { status: "error", message: "O lote é inválido. Valide o arquivo novamente." };
  }

  const { id, rows } = parsed.data;
  const counts = new Map<string, number>();
  for (const { tag } of rows) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  const payload = rows.map(({ line, tag, instrument }) => {
    const checked = importInstrumentSchema.safeParse(instrument);
    const valid = checked.success && checked.data.tag === tag && counts.get(tag) === 1;
    return {
      line,
      tag,
      instrument: valid ? toInstrumentRow(checked.data) : null,
      reason: instrument === null ? "excluded" : "invalid",
    };
  });

  const { data, error } = await supabase.rpc("confirm_inventory_import", { batch_id: id, batch_rows: payload });
  if (error?.message === "inventory_import_batch_conflict") {
    return { status: "error", message: "Este identificador já está ligado a outro lote. Valide o arquivo novamente." };
  }
  if (error?.message === "inventory_import_invalid") {
    return { status: "error", message: "O lote é inválido ou ultrapassa o limite de confirmação." };
  }
  const outcomes = inventoryOutcomesSchema.safeParse(data);
  if (error || !outcomes.success) {
    return { status: "error", message: "Não foi possível confirmar o lote. Tente novamente nesta tela para recuperar o resultado." };
  }
  revalidatePath("/instrumentos");
  return { status: "success", id, outcomes: outcomes.data };
}
