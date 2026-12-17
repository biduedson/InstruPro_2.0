import "server-only";

import { canOperateWorkspace } from "@/lib/workspace-modules";
import { getUserProfile } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspaceNavigationAccess } from "@/lib/workspace-navigation-access";

export type WorkspaceScopeQuery = { unidade?: string; escopo?: string };

export async function getWorkspaceContentContext(query: WorkspaceScopeQuery) {
  const profile = await getUserProfile();
  const scope = query.unidade ?? (query.escopo === "pessoal" ? "personal" : null);
  if (!profile) return { scope, canEdit: false, canAdminister: false };

  const supabase = await createSupabaseServerClient();
  const access = await getWorkspaceNavigationAccess(supabase, profile.id, profile.role, query.unidade === undefined);
  const role = query.unidade ? access.units.find((unit) => unit.id === query.unidade)?.role : access.personalRole;
  const manager = role === "owner" || role === "admin";
  return {
    scope,
    canEdit: canOperateWorkspace(role ?? null),
    // The current reference and procedure administration RPCs also require the global admin role.
    canAdminister: manager && profile.role === "admin",
  };
}
