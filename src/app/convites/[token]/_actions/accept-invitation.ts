"use server";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { RecordFormResult } from "@/components/shared/record-form";
import { getUserProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createInvitationAuthClient, getActivationInvitation, invitationConfirmation } from "@/app/(workspace)/usuarios/_lib/workspace-invitation-server";

const proofCookie = "calibsys-invite-verified";
const cookiePath = "/convites";
const targetSchema = z.object({ token: z.uuid(), confirmation: invitationConfirmation.optional() });
const firstAccessSchema = z.object({ password: z.string().min(8).max(128), displayName: z.string().trim().min(1).max(100) });

function onboardingProof(token: string, userId: string): string {
  const key = process.env.SERVICE_ROLE_KEY;
  if (!key) throw new Error("Configuração do convite indisponível.");
  return createHmac("sha256", key).update("workspace-invitation:" + token + ":" + userId).digest("hex");
}

function equalProof(saved: string | undefined, expected: string): boolean {
  return Boolean(saved && /^[a-f0-9]{64}$/.test(saved) &&
    timingSafeEqual(Buffer.from(saved, "hex"), Buffer.from(expected, "hex")));
}

export async function acceptEmailInvitation(
  target: { token: string; confirmation?: string },
  _state: RecordFormResult,
  form: FormData,
): Promise<RecordFormResult> {
  const invalid = { status: "error", message: "Este convite está indisponível. Peça um novo convite a quem configurou seu acesso." } as const;
  const parsed = targetSchema.safeParse(target);
  if (!parsed.success) return invalid;

  const { token, confirmation } = parsed.data;
  let invitation;
  try {
    invitation = await getActivationInvitation(token);
  } catch {
    return { status: "error", message: "Não foi possível consultar o convite. Tente novamente." };
  }
  if (!invitation || (invitation.kind === "owner" && !confirmation)) return invalid;

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const isRecipient = user?.email?.toLowerCase() === invitation.email &&
    (invitation.kind === "unit" || user.id === invitation.auth_account_id);
  const cookieStore = await cookies();

  if (confirmation) {
    const input = firstAccessSchema.safeParse({ password: form.get("password"), displayName: form.get("displayName") });
    if (!input.success || input.data.password !== form.get("passwordConfirmation")) {
      return { status: "error", message: "Informe seu nome e repita a senha de pelo menos 8 caracteres." };
    }

    const proof = user && isRecipient ? onboardingProof(token, user.id) : undefined;
    if (!proof || !equalProof(cookieStore.get(proofCookie)?.value, proof)) {
      // Verify without touching browser cookies until both links identify the same account.
      const isolated = createInvitationAuthClient();
      const { data, error } = await isolated.auth.verifyOtp({
        token_hash: confirmation, type: invitation.kind === "owner" ? invitation.verification_type : "invite",
      });
      if (error || !data.session || data.user?.email?.toLowerCase() !== invitation.email ||
        (invitation.kind === "owner" && data.user.id !== invitation.auth_account_id)) return invalid;
      const session = await supabase.auth.setSession(data.session);
      if (session.error) return { status: "error", message: "Não foi possível abrir sua sessão. Peça um novo convite." };

      cookieStore.set(proofCookie, onboardingProof(token, data.user.id), {
        path: cookiePath, maxAge: 600, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      });
    }

    const passwordChange = await supabase.auth.updateUser({ password: input.data.password });
    if (passwordChange.error && passwordChange.error.code !== "same_password") return { status: "error", message: "Não foi possível definir a senha. Escolha outra senha e tente novamente." };
    const profile = await getUserProfile();
    if (!profile) return { status: "error", message: "Sua sessão expirou. Entre novamente." };
    const updated = await supabase.from("profiles").update({ display_name: input.data.displayName }).eq("id", profile.id);
    if (updated.error) return { status: "error", message: "Não foi possível salvar seu nome. Tente novamente." };
  } else if (!isRecipient) {
    const password = z.string().min(1).max(128).safeParse(form.get("password"));
    if (!password.success) return { status: "error", message: "Informe a senha da conta convidada." };
    const { data, error } = await supabase.auth.signInWithPassword({ email: invitation.email, password: password.data });
    if (error || data.user?.email?.toLowerCase() !== invitation.email) {
      return { status: "error", message: "Não foi possível entrar. Confira a senha da conta convidada." };
    }
  }

  const { data: destination, error } = invitation.kind === "owner"
    ? await createInvitationAuthClient(true).rpc("complete_workspace_owner_bootstrap", {
      activation_token: token, target_account: invitation.auth_account_id,
    })
    : await supabase.rpc("accept_workspace_unit_email_invitation", { invite_token: token });
  const accepted = z.uuid().safeParse(destination);
  if (error || !accepted.success) return invalid;
  cookieStore.set(proofCookie, "", { path: cookiePath, maxAge: 0 });
  revalidatePath("/usuarios");
  revalidatePath("/unidades");
  redirect(invitation.kind === "owner" ? "/unidades" : "/unidades?unidade=" + accepted.data);
}
