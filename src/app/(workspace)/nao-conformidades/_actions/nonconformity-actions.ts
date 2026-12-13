"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { RecordFormResult } from "@/components/shared/record-form";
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
