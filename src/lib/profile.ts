import "server-only";

import { z } from "zod";
import type { User } from "@supabase/supabase-js";
import { isProfileComplete } from "@/lib/profile-completion-path";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const USER_ROLES = ["admin", "user", "technician", "reviewer", "approver", "auditor", "viewer"] as const;
type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrador",
  user: "Técnico",
  technician: "Técnico",
  reviewer: "Revisor",
  approver: "Aprovador",
  auditor: "Auditor",
  viewer: "Leitura",
};

const profileSchema = z.object({
  display_name: z.string(),
  company: z.string(),
  job_title: z.string(),
  role: z.enum(USER_ROLES),
});

export type AuthenticatedProfile = z.infer<typeof profileSchema> & {
  id: string;
  email: string;
};

export async function hasCompletedProfile(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, accountId: string): Promise<boolean> {
  const { data, error } = await supabase.from("profiles").select("display_name, job_title").eq("id", accountId).maybeSingle();
  return !error && data !== null && isProfileComplete(data);
}

export function isWorkspaceReadOnly(role: UserRole): boolean {
  return role !== "admin" && role !== "user" && role !== "technician";
}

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
  const columns = "display_name, company, job_title, role";
  const existing = await supabase
    .from("profiles")
    .select(columns)
    .eq("id", user.id)
    .maybeSingle();

  if (existing.error) {
    throw new Error("Não foi possível carregar o perfil do usuário.");
  }

  const parsedExisting = profileSchema.safeParse(existing.data);

  if (parsedExisting.success) {
    return { ...parsedExisting.data, id: user.id, email: user.email ?? "" };
  }

  const insert = await supabase
    .from("profiles")
    .insert({ id: user.id })
    .select(columns)
    .single();

  const saved = insert.error?.code === "23505"
    ? await supabase.from("profiles").select(columns).eq("id", user.id).single()
    : insert;
  if (saved.error) {
    throw new Error("Não foi possível criar o perfil do usuário.");
  }

  const parsedInsert = profileSchema.safeParse(saved.data);

  if (!parsedInsert.success) {
    throw new Error("Perfil criado está inválido.");
  }

  return { ...parsedInsert.data, id: user.id, email: user.email ?? "" };
}
