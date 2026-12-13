"use server";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const credentialsSchema = z.object({
  email: z.email(),
  password: z.string().min(6).max(128),
});

export type AuthenticationResult =
  | { status: "success"; message?: string; authenticated?: true }
  | { status: "error"; message: string };

export async function signInWithEmail(
  input: unknown,
): Promise<AuthenticationResult> {
  const credentials = credentialsSchema.safeParse(input);
  if (!credentials.success) {
    return { status: "error", message: "Informe um e-mail e uma senha válidos." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(credentials.data);

  if (error) {
    return { status: "error", message: "E-mail ou senha inválidos." };
  }

  return { status: "success", authenticated: true };
}

export async function signUpWithEmail(
  input: unknown,
): Promise<AuthenticationResult> {
  const credentials = credentialsSchema.safeParse(input);
  if (!credentials.success) {
    return {
      status: "error",
      message: "Informe um e-mail válido e uma senha com ao menos 6 caracteres.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp(credentials.data);

  if (error) {
    return { status: "error", message: "Não foi possível criar a conta. Tente novamente." };
  }

  if (data.session) {
    return { status: "success", authenticated: true };
  }

  return {
    status: "success",
    message: "Conta criada. Confirme seu e-mail para acessar.",
  };
}
