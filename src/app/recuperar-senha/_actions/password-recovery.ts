"use server";

import { z } from "zod";
import type { RecordFormResult } from "@/components/shared/record-form";
import { authEmailToken } from "@/lib/supabase/email-token";
import { createStatelessSupabaseClient } from "@/lib/supabase/stateless";

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
const passwordSchema = z.string().min(8).max(128);

export async function requestPasswordRecovery(_state: RecordFormResult, form: FormData): Promise<RecordFormResult> {
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return { status: "error", message: "Informe um endereço de e-mail válido." };

  // Keep the answer identical for unknown accounts and delivery failures.
  try {
    const { error } = await createStatelessSupabaseClient().auth.resetPasswordForEmail(email.data);
    if (error?.status && error.status >= 500) console.error("[recuperação de senha] O serviço de e-mail não conseguiu processar o pedido.");
  } catch {
    console.error("[recuperação de senha] O serviço de autenticação está indisponível.");
  }
  return { status: "success", message: "Se esse e-mail estiver cadastrado, você receberá um link para redefinir a senha. Confira também a pasta de spam." };
}

export async function resetPassword(token: string, _state: RecordFormResult, form: FormData): Promise<RecordFormResult> {
  const parsed = authEmailToken.safeParse(token);
  const unavailable = { status: "error", message: "O link venceu ou já foi usado. Solicite um novo link." } as const;
  if (!parsed.success) return unavailable;

  const password = passwordSchema.safeParse(form.get("password"));
  if (!password.success || password.data !== form.get("passwordConfirmation")) {
    return { status: "error", message: "Use pelo menos 8 caracteres e repita a mesma senha." };
  }

  // A recovery session belongs only to this request and never replaces a browser session.
  const client = createStatelessSupabaseClient();
  const { data, error } = await client.auth.verifyOtp({ token_hash: parsed.data, type: "recovery" });
  if (error || !data.session) return unavailable;

  const updated = await client.auth.updateUser({ password: password.data });
  if (updated.error) {
    await client.auth.signOut({ scope: "local" });
    return { status: "error", message: updated.error.code === "same_password"
      ? "Escolha uma senha diferente da atual. Solicite um novo link para tentar novamente."
      : "Não foi possível atualizar a senha. Solicite um novo link para tentar novamente." };
  }

  const closedSessions = await client.auth.signOut({ scope: "global" });
  if (closedSessions.error) console.error("[recuperação de senha] Não foi possível encerrar as sessões anteriores.");
  return { status: "success", message: "Senha alterada. Volte ao login para entrar com a nova senha." };
}
