import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { UNIT_ROLES } from "@/lib/workspace-unit-roles";

export const ACCESS_STATUS = {
  active: "Ativo",
  pending: "Pendente",
  expired: "Expirado",
  cancelled: "Cancelado",
};

const accessEntrySchema = z.object({
  entry_id: z.uuid(),
  entry_kind: z.enum(["member", "invitation"]),
  name: z.string(),
  email: z.string().nullable(),
  role: z.enum(UNIT_ROLES),
  status: z.enum(["active", "pending", "expired", "cancelled"]),
});

export type UnitAccessEntry = z.infer<typeof accessEntrySchema>;

export async function hasManagedUnit(accountId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const [owned, administered] = await Promise.all([
    supabase.from("workspace_units").select("id, workspace_organizations!inner(created_by)")
      .eq("workspace_organizations.created_by", accountId).limit(1),
    supabase.from("workspace_unit_members").select("unit_id").eq("account_id", accountId)
      .eq("role", "admin").not("accepted_at", "is", null).limit(1),
  ]);
  return Boolean(owned.data?.length || administered.data?.length);
}

export async function getUnitAccess(unitId: string): Promise<UnitAccessEntry[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("list_workspace_unit_access", { target_unit: unitId });
  const entries = z.array(accessEntrySchema).safeParse(data);
  return !error && entries.success ? entries.data : null;
}
