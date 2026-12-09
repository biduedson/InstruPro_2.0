import "server-only";

import { z } from "zod";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const USER_ROLES = ["admin", "user"] as const;
export type UserRole = (typeof USER_ROLES)[number];

const profileSchema = z.object({
  display_name: z.string(),
  company: z.string(),
  job_title: z.string(),
  role: z.enum(USER_ROLES),
});

export type AuthenticatedProfile = z.infer<typeof profileSchema> & {
  email: string;
};

/**
 * Devolve o perfil do usuário autenticado. Se ainda não existir linha em
 * `profiles`, cria uma com papel `user`. O papel nunca vem do cliente.
 */
export async function getUserProfile(): Promise<AuthenticatedProfile | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    return null;
  }

  return ensureProfile(data.user);
}

async function ensureProfile(user: User): Promise<AuthenticatedProfile | null> {
  const supabase = await createSupabaseServerClient();
  const existing = await supabase
    .from("profiles")
    .select("display_name, company, job_title, role")
    .eq("id", user.id)
    .maybeSingle();

  if (existing.error) {
    throw new Error("Não foi possível carregar o perfil do usuário.");
  }

  const parsedExisting = profileSchema.safeParse(existing.data);

  if (parsedExisting.success) {
    return { ...parsedExisting.data, email: user.email ?? "" };
  }

  const insert = await supabase
    .from("profiles")
    .insert({ id: user.id })
    .select("display_name, company, job_title, role")
    .single();

  if (insert.error) {
    throw new Error("Não foi possível criar o perfil do usuário.");
  }

  const parsedInsert = profileSchema.safeParse(insert.data);

  if (!parsedInsert.success) {
    throw new Error("Perfil criado está inválido.");
  }

  return { ...parsedInsert.data, email: user.email ?? "" };
}
