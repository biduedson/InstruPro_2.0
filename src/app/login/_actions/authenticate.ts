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
    return { status: "error", message: "Enter a valid email and password." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(credentials.data);

  if (error) {
    return { status: "error", message: "Invalid email or password." };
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
      message: "Enter a valid email and a password with at least 6 characters.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp(credentials.data);

  if (error) {
    return { status: "error", message: "Could not create account. Try again." };
  }

  if (data.session) {
    return { status: "success" };
  }

  return {
    status: "success",
    message: "Account created. Check your email to confirm your address.",
  };
}
