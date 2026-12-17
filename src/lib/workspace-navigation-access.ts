import "server-only";

import { z } from "zod";
import { unitRole } from "@/lib/workspace-unit-roles";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import type { WorkspaceAccess, WorkspaceUnitAccess } from "@/lib/workspace-modules";

const unitsSchema = z.array(z.object({
  id: z.uuid(),
  name: z.string(),
  workspace_organizations: z.object({ created_by: z.uuid() }),
  workspace_unit_members: z.array(z.object({ role: unitRole, accepted_at: z.string().nullable() })),
}));

export async function getWorkspaceNavigationAccess(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  accountId: string,
  profileRole: string,
  includePersonal = true,
): Promise<WorkspaceAccess> {
  const { data, error } = await supabase.from("workspace_units")
    .select("id, name, workspace_organizations(created_by), workspace_unit_members(role, accepted_at)")
    .eq("workspace_unit_members.account_id", accountId)
    .order("name")
    .order("id");
  if (error) throw new Error("Não foi possível conferir as unidades da sua conta.");

  const units = unitsSchema.parse(data).flatMap<WorkspaceUnitAccess>((unit) => {
    const member = unit.workspace_unit_members.find((item) => item.accepted_at !== null);
    const role = unit.workspace_organizations.created_by === accountId ? "owner" : member?.role;
    return role ? [{ id: unit.id, name: unit.name, role }] : [];
  });
  const personal = unitRole.safeParse(profileRole === "user" ? "technician" : profileRole);
  if (!personal.success || !includePersonal) return { units, personalRole: null };
  if (!units.length) return { units, personalRole: personal.data };

  // RLS restricts personal records to their account, including history left outside a unit.
  const existing = await supabase.from("instruments").select("id").is("workspace_unit_id", null).limit(1);
  if (existing.error) throw new Error("Não foi possível conferir o inventário pessoal.");
  if (existing.data.length) return { units, personalRole: personal.data };

  const history = await supabase.from("calibrations").select("id").is("workspace_unit_id", null).limit(1);
  if (history.error) throw new Error("Não foi possível conferir o histórico pessoal.");
  return { units, personalRole: history.data.length ? personal.data : null };
}
