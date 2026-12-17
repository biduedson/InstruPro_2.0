import "server-only";

import { z } from "zod";
import { hasCompletedProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type Target = { workspaceUnitId: string | null } | { instrumentId: string };
type Access = { status: "allowed"; supabase: Client } | { status: "denied"; message: string };

export async function getInstrumentOperator(target: Target): Promise<Access> {
  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return { status: "denied", message: "Sua sessão expirou. Entre novamente." };
  if (!(await hasCompletedProfile(supabase, auth.user.id))) {
    return { status: "denied", message: "Complete seu perfil para continuar." };
  }

  let unitId: string | null;
  if ("instrumentId" in target) {
    const row = await supabase.from("instruments").select("workspace_unit_id")
      .eq("id", target.instrumentId).maybeSingle();
    const scope = z.object({ workspace_unit_id: z.uuid().nullable() }).safeParse(row.data);
    if (!scope.success) return { status: "denied", message: "Instrumento indisponível para sua conta." };
    unitId = scope.data.workspace_unit_id;
  } else {
    unitId = target.workspaceUnitId;
  }

  const { data, error } = await supabase.rpc("can_operate_instrument_scope", { target_unit: unitId });
  if (error) return { status: "denied", message: "Não foi possível verificar sua permissão." };
  if (data !== true) return { status: "denied", message: "Sua conta não pode alterar este inventário." };
  return { status: "allowed", supabase };
}
