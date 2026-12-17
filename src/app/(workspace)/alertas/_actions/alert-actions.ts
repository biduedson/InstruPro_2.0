"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import type { RecordFormResult } from "@/components/shared/record-form";
import { hasCompletedProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const policySchema = z.object({
  unitId: z.uuid(), version: z.number().int().nonnegative(), enabled: z.boolean(), email: z.boolean(),
  lead: z.coerce.number().int().min(0).max(30),
  repeat: z.coerce.number().int().min(1).max(30),
  escalation: z.coerce.number().int().min(1).max(90),
  recipients: z.array(z.uuid()).max(100), escalations: z.array(z.uuid()).max(100),
}).refine((data) => !data.enabled || data.recipients.length > 0);

export async function saveAlertPolicy(unitId: string, version: number, _result: RecordFormResult, form: FormData): Promise<RecordFormResult> {
  const parsed = policySchema.safeParse({
    unitId, version, enabled: form.has("enabled"), email: form.has("email"), lead: form.get("lead"),
    repeat: form.get("repeat"), escalation: form.get("escalation"), recipients: form.getAll("recipient"), escalations: form.getAll("escalate"),
  });
  if (!parsed.success) return { status: "error", message: "Confira os prazos e selecione ao menos um destinatário principal para ativar." };
  const supabase = await createSupabaseServerClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return { status: "error", message: "Entre novamente para configurar os alertas." };
  if (!(await hasCompletedProfile(supabase, auth.user.id))) {
    return { status: "error", message: "Complete seu perfil para continuar." };
  }
  const values = parsed.data;
  const result = await supabase.rpc("save_calibration_alert_policy", {
    target_unit: values.unitId, expected_version: values.version, turn_on: values.enabled, send_email: values.email,
    advance_days: values.lead, every_days: values.repeat, escalate_days: values.escalation, notify_members: values.recipients,
    escalate_members: values.escalations,
  });
  if (result.error) return { status: "error",
    message: result.error.message === "calibration_alert_policy_changed" ? "Outra sessão alterou a política. Atualize a página."
      : result.error.code === "42501" ? "Somente administradores da unidade podem alterar a política."
        : "Verifique os prazos e se os destinatários ainda têm vínculo ativo." };
  revalidatePath("/alertas");
  return { status: "success", message: "Política salva." };
}

export async function markAlertRead(id: string): Promise<void> {
  if (!z.uuid().safeParse(id).success) return;
  const supabase = await createSupabaseServerClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return;
  if (!(await hasCompletedProfile(supabase, auth.user.id))) {
    return;
  }
  const result = await supabase.rpc("mark_calibration_alert_read", { target_alert: id });
  if (!result.error) revalidatePath("/alertas");
}
