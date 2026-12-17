"use server";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const profileInputSchema = z.object({
  display_name: z.string().trim().min(1, "Informe o nome.").max(100),
  job_title: z.string().trim().min(1, "Informe seu cargo.").max(100),
  company: z.string().trim().max(160),
});

export type ProfileInput = z.infer<typeof profileInputSchema>;

export type ProfileActionResult =
  | { status: "success"; message?: string }
  | { status: "error"; message: string };

export async function saveProfile(input: unknown): Promise<ProfileActionResult> {
  const parsed = profileInputSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  }

  const { error: upsertError } = await supabase
    .from("profiles")
    .upsert({ id: data.user.id, ...parsed.data });

  if (upsertError) {
    return { status: "error", message: "Não foi possível salvar o perfil." };
  }

  return { status: "success", message: "Perfil atualizado." };
}
