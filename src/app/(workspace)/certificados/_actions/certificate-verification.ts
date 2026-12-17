"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { RecordFormResult } from "@/components/shared/record-form";
import { hasCompletedProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const input = z.object({ id: z.uuid(), unitId: z.uuid().nullable(), revision: z.number().int().positive(), publish: z.boolean(), token: z.uuidv4().nullable() });

export async function changeCertificateVerification(
  target: { id: string; unitId: string | null; revision: number; publish: boolean; token: string | null },
  _previous: RecordFormResult, form: FormData,
): Promise<RecordFormResult> {
  const parsed = input.safeParse(target);
  if (!parsed.success || (target.publish && form.get("confirm_public") !== "on")) {
    return { status: "error", message: "Confirme a publicação da consulta para continuar." };
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { status: "error", message: "Entre novamente para alterar a consulta." };
  if (!(await hasCompletedProfile(supabase, data.user.id))) {
    return { status: "error", message: "Complete seu perfil para continuar." };
  }
  const item = parsed.data;
  const result = await supabase.rpc("set_certificate_verification_link", {
    target_certificate: item.id, target_unit: item.unitId, target_revision: item.revision, publish_link: item.publish, expected_token: item.token,
  });
  if (result.error) return { status: "error", message: result.error.message === "certificate_verification_link_changed"
    ? "O link mudou. Atualize a página e confira o código." : result.error.code === "42501"
    ? "Sua conta não pode alterar a consulta desta revisão." : "Não foi possível atualizar a consulta da revisão." };
  revalidatePath("/certificados");
  return { status: "success", message: item.publish ? "Consulta pública ativada." : "Link revogado." };
}
