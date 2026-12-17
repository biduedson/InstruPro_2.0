"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { RecordFormResult } from "@/components/shared/record-form";
import { hasCompletedProfile, ROLE_LABELS } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { UNIT_ROLES } from "@/lib/workspace-unit-roles";
import { DEFAULT_UNIT_INVITE_ROLE, unitAccessCommand } from "../_lib/unit-access-schema";
import { readInvitationMailConfig, sendWorkspaceInvitation } from "../_lib/send-workspace-invitation";

type Target =
  | { command: "invite"; unitId: string }
  | { command: "changeRole" | "revoke"; unitId: string; accountId: string }
  | { command: "cancelEmailInvite" | "resendEmailInvite"; unitId: string; invitationId: string };

export async function manageUnitAccess(target: Target, _state: RecordFormResult, form: FormData): Promise<RecordFormResult> {
  const label = form.get("role");
  const role = target.command === "invite" && (label === null || label === "")
    ? DEFAULT_UNIT_INVITE_ROLE
    : UNIT_ROLES.find((value) => ROLE_LABELS[value] === label);
  const parsed = unitAccessCommand.safeParse({ ...target, role, email: form.get("email"), jobTitle: form.get("jobTitle") });
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.path[0] === "jobTitle" ? "Informe um cargo com at? 100 caracteres." : "Confira os dados informados." };

  const supabase = await createSupabaseServerClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return { status: "error", message: "Sua sessão expirou. Entre novamente." };
  if (!(await hasCompletedProfile(supabase, auth.user.id))) {
    return { status: "error", message: "Complete seu perfil para continuar." };
  }

  const action = parsed.data;
  if (action.command === "invite" || action.command === "resendEmailInvite") {
    const smtp = readInvitationMailConfig();
    if (!smtp) return { status: "error", message: "O envio de convites por e-mail ainda precisa ser configurado neste ambiente." };

    const created = action.command === "invite"
      ? await supabase.rpc("create_workspace_unit_email_invitation", {
        target_unit: action.unitId, recipient_email: action.email,
        recipient_job_title: action.jobTitle, member_role: action.role,
      }).single()
      : await supabase.rpc("renew_workspace_unit_email_invitation", {
        target_unit: action.unitId, target_invitation: action.invitationId,
      });

    if (created.error) {
      const message = {
        "42501": "Sua conta não tem permissão para enviar este convite.",
        "23505": "Já existe um vínculo ou convite pendente para este e-mail na unidade.",
        "22023": "Confira o e-mail ou aguarde um minuto para reenviar o convite.",
      }[created.error.code] ?? "Não foi possível preparar o convite.";
      return { status: "error", message };
    }

    revalidatePath("/usuarios");
    const token = z.union([z.uuid(), z.object({ invite_token: z.uuid() }).transform((value) => value.invite_token)]).safeParse(created.data);
    if (!token.success) return { status: "error", message: "Não foi possível gerar o link do convite." };
    try {
      await sendWorkspaceInvitation(token.data, smtp);
    } catch {
      return { status: "error", message: "O convite ficou pendente. Se o e-mail não chegar, use Reenviar convite." };
    }
    return { status: "success", message: "Convite enviado por e-mail." };
  }

  const result = await (function () {
    switch (action.command) {
      case "changeRole":
        return supabase.rpc("change_workspace_unit_member_role", { target_unit: action.unitId, target_account: action.accountId, member_role: action.role });
      case "revoke":
        return supabase.rpc("revoke_workspace_unit_member", { target_unit: action.unitId, target_account: action.accountId });
      case "cancelEmailInvite":
        return supabase.rpc("cancel_workspace_unit_email_invitation", { target_unit: action.unitId, target_invitation: action.invitationId });
    }
  })();
  if (result.error) {
    const message = {
      "42501": "Sua conta não tem permissão para concluir esta operação.",
      "23503": "A conta ou unidade indicada está indisponível.",
      "23505": "Já existe vínculo para esta conta na unidade.",
    }[result.error.code] ?? "Não foi possível salvar a alteração.";
    return { status: "error", message };
  }

  revalidatePath("/usuarios");
  revalidatePath("/unidades");
  return { status: "success", message: "Alteração salva." };
}
