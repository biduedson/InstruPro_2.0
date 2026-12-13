"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { RecordFormResult } from "@/components/shared/record-form";
import { ROLE_LABELS } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { UNIT_ROLES, unitDirectoryCommand } from "../_lib/unit-directory-schema";

type Command = z.infer<typeof unitDirectoryCommand>;
type Target = { command: Command["command"]; organizationId?: string; unitId?: string; accountId?: string; required?: boolean };

export async function changeUnitDirectory(
  target: Target,
  _state: RecordFormResult,
  form: FormData,
): Promise<RecordFormResult> {
  const fields = Object.fromEntries(form);
  const role = UNIT_ROLES.find((value) => ROLE_LABELS[value] === fields.role);
  const parsed = unitDirectoryCommand.safeParse({ ...fields, ...target, role });
  if (!parsed.success) return { status: "error", message: "Confira os dados informados." };

  const supabase = await createSupabaseServerClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return { status: "error", message: "Sua sessão expirou. Entre novamente." };

  const action = parsed.data;
  const result = await (function () {
    switch (action.command) {
      case "createOrganization":
        return supabase.rpc("create_workspace_organization", { organization_name: action.organization, first_unit_name: action.name });
      case "createUnit":
        return supabase.rpc("create_workspace_unit", { target_organization: action.organizationId, unit_name: action.name });
      case "invite":
        return supabase.rpc("invite_workspace_unit_member", { target_unit: action.unitId, target_account: action.account, member_role: action.role });
      case "reviewPolicy":
        return supabase.rpc("set_unit_calibration_review", { target_unit: action.unitId, required: action.required });
      case "nonconformityPolicy":
        return supabase.rpc("set_unit_nonconformity_policy", { target_unit: action.unitId, enabled: action.required });
      case "accept":
        return supabase.rpc("accept_workspace_unit_invitation", { target_unit: action.unitId });
      case "revoke":
        return supabase.rpc("revoke_workspace_unit_member", { target_unit: action.unitId, target_account: action.accountId });
    }
  })();
  if (result.error) {
    const message = {
      "42501": "Sua conta não tem permissão para concluir esta operação.",
      "23503": "A conta ou unidade indicada está indisponível.",
      "23505": "Já existe um cadastro com esses dados.",
    }[result.error.code] ?? "Não foi possível salvar a alteração.";
    return { status: "error", message };
  }

  revalidatePath("/unidades");
  if (action.command === "reviewPolicy") revalidatePath("/calibracoes");
  const selected = z.uuid().safeParse(result.data);
  if (selected.success) redirect("/unidades?unidade=" + selected.data);
  return { status: "success", message: "Alteração salva." };
}
