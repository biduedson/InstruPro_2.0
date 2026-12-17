"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { RecordFormResult } from "@/components/shared/record-form";
import { hasCompletedProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const reviewDecisionSchema = z.object({
  calibrationId: z.uuid(),
  state: z.enum(["pending_review", "pending_approval"]),
  decision: z.enum(["Aceitar", "Rejeitar"]),
  reason: z.string().trim().min(1).max(1000),
});

export async function decideCalibrationReview(
  target: { calibrationId: string; state: "pending_review" | "pending_approval" },
  _state: RecordFormResult,
  form: FormData,
): Promise<RecordFormResult> {
  const parsed = reviewDecisionSchema.safeParse({ ...target, decision: form.get("decision"), reason: form.get("reason") });
  if (!parsed.success) return { status: "error", message: "Escolha uma decisão e informe o motivo." };
  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  if (!(await hasCompletedProfile(supabase, auth.user.id))) {
    return { status: "error", message: "Complete seu perfil para continuar." };
  }

  const { data, error } = await supabase.rpc("transition_calibration_review", {
    target_calibration: parsed.data.calibrationId,
    expected_state: parsed.data.state,
    decision: parsed.data.decision === "Aceitar" ? "accept" : "reject",
    decision_reason: parsed.data.reason,
  });
  if (error) {
    const message = error.message === "calibration_review_reference_invalidated"
      ? "O certificado de referência foi invalidado. A calibração precisa ser rejeitada e refeita."
      : error.message === "calibration_review_state_changed"
        ? "A situação mudou em outra sessão. Atualize a página e confira a nova etapa."
        : error.code === "42501"
          ? "A decisão deve ser registrada por outra conta, com o papel designado para esta etapa."
          : "Não foi possível registrar a decisão.";
    return { status: "error", message };
  }

  revalidatePath("/calibracoes");
  if (data === "released") {
    revalidatePath("/certificados");
    revalidatePath("/instrumentos");
    revalidatePath("/nao-conformidades");
    revalidatePath("/planejamento");
  }
  return { status: "success", message: "Decisão registrada." };
}
