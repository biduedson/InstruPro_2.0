"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { RecordFormResult } from "@/components/shared/record-form";
import { integrationScope } from "@/lib/integration-contract";
import { hasCompletedProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type IssueCredentialResult = { status: "success"; token: string } | { status: "error"; message: string } | null;
const issuanceSchema = z.object({
  unitId: z.uuid(), name: z.string().trim().min(1).max(80), validDays: z.coerce.number().int().min(1).max(180),
  scopes: z.array(integrationScope).min(1).max(3),
});
const revokeSchema = z.object({ unitId: z.uuid(), credentialId: z.uuid() });

export async function issueIntegrationCredential(
  unitId: string, _previous: IssueCredentialResult, form: FormData,
): Promise<IssueCredentialResult> {
  const parsed = issuanceSchema.safeParse({ unitId, name: form.get("name"), validDays: form.get("valid_days"), scopes: form.getAll("scope") });
  if (!parsed.success) return { status: "error", message: "Informe um nome, de 1 a 180 dias de validade e pelo menos uma permissão." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { status: "error", message: "Entre novamente para criar a credencial." };
  if (!(await hasCompletedProfile(supabase, data.user.id))) {
    return { status: "error", message: "Complete seu perfil para continuar." };
  }
  const token = "cal_v1_" + randomBytes(32).toString("base64url");
  const result = await supabase.rpc("create_integration_credential", {
    target_unit: parsed.data.unitId, credential_label: parsed.data.name,
    hash_hex: createHash("sha256").update(token, "utf8").digest("hex"),
    permissions: parsed.data.scopes, valid_days: parsed.data.validDays,
  });
  if (result.error) return { status: "error", message: result.error.code === "42501"
    ? "Somente administradores da unidade podem emitir credenciais." : "Não foi possível emitir a credencial." };
  revalidatePath("/integracoes");
  return { status: "success", token };
}

export async function revokeIntegrationCredential(
  unitId: string, credentialId: string,
): Promise<RecordFormResult> {
  const parsed = revokeSchema.safeParse({ unitId, credentialId });
  if (!parsed.success) return { status: "error", message: "Credencial inválida." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { status: "error", message: "Entre novamente para revogar a credencial." };
  if (!(await hasCompletedProfile(supabase, data.user.id))) {
    return { status: "error", message: "Complete seu perfil para continuar." };
  }
  const result = await supabase.rpc("revoke_integration_credential", {
    target_unit: parsed.data.unitId, target_credential: parsed.data.credentialId,
  });
  if (result.error) return { status: "error", message: result.error.code === "42501"
    ? "Somente administradores da unidade podem revogar credenciais." : "Não foi possível revogar a credencial." };
  revalidatePath("/integracoes");
  return { status: "success", message: "Credencial revogada." };
}
