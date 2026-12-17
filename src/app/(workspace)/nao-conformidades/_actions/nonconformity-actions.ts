"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { RecordFormResult } from "@/components/shared/record-form";
import { hasCompletedProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const description = z.string().trim().min(1).max(1000);
const impactSchema = z.object({
  products: description, processes: description, area: description, responsible: description,
});

export async function assessNonconformityImpact(
  target: { id: string; version: number }, _state: RecordFormResult, form: FormData,
): Promise<RecordFormResult> {
  const record = z.object({ id: z.uuid(), version: z.number().int().positive() }).safeParse(target);
  const impact = impactSchema.safeParse(Object.fromEntries(form));
  if (!record.success || !impact.success) {
    return { status: "error", message: "Informe todos os campos da avaliação de impacto." };
  }
  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  if (!(await hasCompletedProfile(supabase, auth.user.id))) {
    return { status: "error", message: "Complete seu perfil para continuar." };
  }

  const { error } = await supabase.rpc("assess_instrument_nonconformity", {
    target_case: record.data.id, expected_version: record.data.version, impact: impact.data,
  });
  if (error) {
    const message = error.code === "42501" ? "Você precisa de permissão de escrita nesta unidade."
      : error.code === "23514" ? "A avaliação mudou. Atualize a página antes de continuar."
        : "Não foi possível salvar a avaliação de impacto.";
    return { status: "error", message };
  }

  revalidatePath("/nao-conformidades");
  return { status: "success", message: "Avaliação de impacto registrada." };
}

const treatmentText = z.string().trim().min(1).max(2000);
const treatmentSchema = z.object({
  containment: treatmentText, cause: treatmentText, corrective: treatmentText,
  preventive: treatmentText, responsible: treatmentText, due_on: z.iso.date(),
  completed_on: z.iso.date().or(z.literal("")),
  evidence: z.string().trim().max(2000),
  evidence_url: z.url().refine((link) => /^https?:\/\//.test(link)).or(z.literal("")),
});
const caseTargetSchema = z.object({ id: z.uuid(), version: z.number().int().positive() });

export async function saveNonconformityTreatment(
  target: { id: string; version: number }, _state: RecordFormResult, form: FormData,
): Promise<RecordFormResult> {
  const record = caseTargetSchema.safeParse(target);
  const treatment = treatmentSchema.safeParse(Object.fromEntries(form));
  if (!record.success || !treatment.success) {
    return { status: "error", message: "Confira o tratamento, as datas e o link da evidência." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  if (!(await hasCompletedProfile(supabase, auth.user.id))) {
    return { status: "error", message: "Complete seu perfil para continuar." };
  }
  const { error } = await supabase.rpc("save_nonconformity_treatment", {
    target_case: record.data.id, expected_version: record.data.version, treatment: treatment.data,
  });
  if (error) {
    return { status: "error", message: error.code === "23514" ? "O registro mudou. Atualize a página."
      : error.code === "42501" ? "Você precisa de permissão de escrita nesta unidade."
        : "Confira o tratamento e as datas antes de salvar." };
  }
  revalidatePath("/nao-conformidades");
  return { status: "success", message: "Tratamento salvo." };
}

export async function closeNonconformity(
  target: { id: string; version: number }, _state: RecordFormResult, form: FormData,
): Promise<RecordFormResult> {
  const record = caseTargetSchema.safeParse(target);
  const verification = treatmentText.safeParse(form.get("verification"));
  if (!record.success || !verification.success) return { status: "error", message: "Informe o resultado da verificação." };

  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  if (!(await hasCompletedProfile(supabase, auth.user.id))) {
    return { status: "error", message: "Complete seu perfil para continuar." };
  }
  const { data, error } = await supabase.rpc("close_instrument_nonconformity", {
    target_case: record.data.id, expected_version: record.data.version, verification: verification.data,
  });
  if (error) {
    const messages: Record<string, string> = {
      nonconformity_approved_retest_required: "É necessária uma nova calibração aprovada e liberada após a falha, com data a partir da conclusão das ações.",
      nonconformity_pending_failure: "Há uma reprovação mais recente aguardando revisão. Resolva-a antes de encerrar.",
      nonconformity_treatment_incomplete: "Registre o impacto, a conclusão do tratamento e a evidência.",
      nonconformity_treatment_changed: "O registro mudou. Atualize a página.",
      nonconformity_closure_forbidden: "O encerramento exige administração da unidade.",
    };
    return { status: "error", message: messages[error.message] ?? "Não foi possível encerrar a não conformidade." };
  }
  revalidatePath("/nao-conformidades");
  revalidatePath("/instrumentos");
  return { status: "success", message: data === true
    ? "Não conformidade encerrada e estado operacional restaurado."
    : "Não conformidade encerrada. O instrumento permanece bloqueado." };
}
