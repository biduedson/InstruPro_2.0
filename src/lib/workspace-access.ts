import "server-only";

import { hasCompletedProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type WorkspaceOperator =
  | { status: "allowed"; supabase: Awaited<ReturnType<typeof createSupabaseServerClient>> }
  | { status: "denied"; message: string };

export async function getWorkspaceOperator(): Promise<WorkspaceOperator> {
  const supabase = await createSupabaseServerClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) {
    return { status: "denied", message: "Sua sessão expirou. Entre novamente." };
  }
  if (!(await hasCompletedProfile(supabase, auth.user.id))) {
    return { status: "denied", message: "Complete seu perfil para continuar." };
  }

  const { data, error } = await supabase.rpc("can_operate_workspace");
  if (error) return { status: "denied", message: "Não foi possível verificar sua permissão." };
  if (data !== true) return { status: "denied", message: "Seu perfil tem acesso somente para consulta." };
  return { status: "allowed", supabase };
}
