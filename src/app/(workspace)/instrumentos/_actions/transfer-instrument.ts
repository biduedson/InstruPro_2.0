"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { RecordFormResult } from "@/components/shared/record-form";
import { getInstrumentOperator } from "../_lib/instrument-access";

const transferSchema = z.object({
  instrumentId: z.uuid(),
  unitId: z.uuid(),
  confirmed: z.literal("on"),
});

export async function transferInstrument(instrumentId: string, _state: RecordFormResult, form: FormData): Promise<RecordFormResult> {
  const input = transferSchema.safeParse({ instrumentId, unitId: form.get("unit_id"), confirmed: form.get("confirmed") });
  if (!input.success) return { status: "error", message: "Selecione a unidade e confirme a transferência." };

  const operator = await getInstrumentOperator({ workspaceUnitId: input.data.unitId });
  if (operator.status === "denied") return { status: "error", message: operator.message };

  const { error } = await operator.supabase.rpc("transfer_personal_instrument", {
    target_instrument: input.data.instrumentId,
    target_unit: input.data.unitId,
  });
  if (error) {
    const message = error.message === "instrument_transfer_has_calibration_records"
      ? "Este instrumento possui calibração ou rascunho. A transferência precisa incluir esses registros."
      : error.code === "23505"
        ? "Já existe um instrumento com esta TAG na unidade de destino."
        : error.code === "42501"
          ? "Sua conta precisa ter permissão de escrita no inventário pessoal e na unidade de destino."
          : "Não foi possível transferir o instrumento.";
    return { status: "error", message };
  }

  revalidatePath("/instrumentos");
  revalidatePath("/instrumentos/" + input.data.instrumentId);
  redirect("/instrumentos?unidade=" + input.data.unitId);
}
