"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { RecordFormResult } from "@/components/shared/record-form";
import { hasCompletedProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const requestSchema = z.object({
  id: z.uuid(), unitId: z.uuid().nullable(), revision: z.number().int().nonnegative(),
  reason: z.string().trim().max(1000), note: z.string().trim().max(2000), confirm: z.literal("on"),
}).refine((values) => values.revision === 0 || values.reason.length > 0);

export async function signCertificate(
  id: string, unitId: string | null, revision: number, _previous: RecordFormResult, form: FormData,
): Promise<RecordFormResult> {
  const request = requestSchema.safeParse({
    id, unitId, revision, reason: form.get("reason") ?? "", note: form.get("note") ?? "", confirm: form.get("confirm"),
  });
  if (!request.success) return { status: "error", message: "Confirme a assinatura e preencha a justificativa da revisão." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { status: "error", message: "Entre novamente para assinar o certificado." };
  if (!(await hasCompletedProfile(supabase, data.user.id))) {
    return { status: "error", message: "Complete seu perfil para continuar." };
  }
  const values = request.data;
  const result = await supabase.rpc("sign_calibration_certificate", {
    target_certificate: values.id, target_unit: values.unitId, expected_revision: values.revision,
    correction_reason: values.reason, edition_note: values.note, confirmed: true,
  });
  if (result.error) {
    const message = result.error.message === "certificate_revision_changed" ? "Outra sessão emitiu uma revisão. Atualize o certificado."
      : result.error.message === "certificate_integrity_failed" ? "A verificação da revisão anterior falhou."
        : result.error.code === "42501" ? "Sua conta não pode assinar este certificado." : "Não foi possível assinar o certificado.";
    return { status: "error", message };
  }
  const next = z.number().int().positive().safeParse(result.data);
  if (!next.success) return { status: "error", message: "Não foi possível localizar a revisão assinada." };
  const params = new URLSearchParams({ id: values.id, revisao: String(next.data) });
  if (values.unitId) params.set("unidade", values.unitId);
  revalidatePath("/certificados");
  redirect("/certificados?" + params);
}
