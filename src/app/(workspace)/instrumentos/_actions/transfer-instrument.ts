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
  includeCalibrationRecords: z.literal("on").nullable(),
});

export async function transferInstrument(instrumentId: string, _state: RecordFormResult, form: FormData): Promise<RecordFormResult> {
  const input = transferSchema.safeParse({
    instrumentId,
    unitId: form.get("unit_id"),
    confirmed: form.get("confirmed"),
    includeCalibrationRecords: form.get("include_calibration_records"),
  });
  if (!input.success) return { status: "error", message: "Selecione a unidade e confirme a transferência." };

  const operator = await getInstrumentOperator({ workspaceUnitId: input.data.unitId });
  if (operator.status === "denied") return { status: "error", message: operator.message };

  const { error } = await operator.supabase.rpc("transfer_personal_instrument", {
    target_instrument: input.data.instrumentId,
    target_unit: input.data.unitId,
    include_calibration_records: input.data.includeCalibrationRecords === "on",
  });
  if (error) {
    switch (error.message) {
      case "instrument_transfer_has_calibration_records":
        return { status: "error", message: "Marque a opção de incluir calibrações e rascunhos para transferir este instrumento." };
      case "instrument_transfer_draft_requires_personal_evidence":
        return { status: "error", message: "Um rascunho depende de referência, procedimento ou leitura do inventário pessoal. Conclua a calibração no inventário pessoal antes de transferir." };
    }
    switch (error.code) {
      case "23505":
        return { status: "error", message: "Já existe um instrumento com esta TAG na unidade de destino." };
      case "42501":
        return { status: "error", message: "Sua conta precisa ter permissão de escrita no inventário pessoal e na unidade de destino." };
      case "55P03":
        return { status: "error", message: "Há uma gravação de rascunho em andamento. Tente transferir novamente." };
      default:
        return { status: "error", message: "Não foi possível transferir o instrumento." };
    }
  }

  revalidatePath("/instrumentos");
  revalidatePath("/calibracoes");
  revalidatePath("/certificados");
  revalidatePath("/instrumentos/" + input.data.instrumentId);
  redirect("/instrumentos?unidade=" + input.data.unitId);
}
