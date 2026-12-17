import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { unitDirectorySchema, type WorkspaceUnit } from "./unit-directory-schema";

type Directory = { accountId: string; units: WorkspaceUnit[] | null };

export function getUnitManagementRole(unit: WorkspaceUnit, accountId: string): "owner" | "admin" | null {
  if (unit.workspace_organizations.created_by === accountId) return "owner";
  return unit.workspace_unit_members.some((member) =>
    member.account_id === accountId && member.role === "admin" && member.accepted_at !== null) ? "admin" : null;
}

export async function getUnitDirectory(): Promise<Directory | null> {
  const supabase = await createSupabaseServerClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return null;

  const result = await supabase.from("workspace_units").select(
    "id, name, organization_id, calibration_review_required, block_failed_calibration, workspace_organizations(name, created_by), workspace_unit_members(account_id, role, accepted_at)",
  ).order("name").order("account_id", { referencedTable: "workspace_unit_members" });
  const units = unitDirectorySchema.safeParse(result.data);
  return { accountId: auth.user.id, units: units.success ? units.data : null };
}
