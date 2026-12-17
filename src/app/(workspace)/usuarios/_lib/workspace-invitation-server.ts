import "server-only";

import { z } from "zod";
import { createStatelessSupabaseClient } from "@/lib/supabase/stateless";
import { unitRole } from "@/lib/workspace-unit-roles";

export { authEmailToken as invitationConfirmation } from "@/lib/supabase/email-token";

const invitationSchema = z.object({
  email: z.email(),
  role: unitRole,
  unit_name: z.string(),
  organization_name: z.string(),
  expires_at: z.iso.datetime({ offset: true }),
});

const ownerBootstrapSchema = invitationSchema.pick({ email: true, expires_at: true }).extend({
  auth_account_id: z.uuid(),
  verification_type: z.enum(["invite", "recovery"]),
});

export type WorkspaceInvitation = z.infer<typeof invitationSchema>;
export type ActivationInvitation =
  | (WorkspaceInvitation & { kind: "unit" })
  | (z.infer<typeof ownerBootstrapSchema> & { kind: "owner" });

export async function getActivationInvitation(token: string): Promise<ActivationInvitation | null> {
  const invitation = await getWorkspaceInvitation(token);
  if (invitation) return { ...invitation, kind: "unit" };

  const client = createInvitationAuthClient(true);
  const { data, error } = await client.rpc("get_workspace_owner_bootstrap", { activation_token: token }).maybeSingle();
  if (error) throw new Error("Não foi possível consultar a ativação inicial.");
  const bootstrap = ownerBootstrapSchema.safeParse(data);
  return bootstrap.success ? { ...bootstrap.data, kind: "owner" } : null;
}

export function createInvitationAuthClient(administrative = false) {
  if (!administrative) return createStatelessSupabaseClient();
  const key = process.env.SERVICE_ROLE_KEY;
  if (!key) throw new Error("Configuração de autenticação dos convites indisponível.");
  return createStatelessSupabaseClient(key);
}

export async function getWorkspaceInvitation(token: string): Promise<WorkspaceInvitation | null> {
  const client = createInvitationAuthClient(true);
  const { data, error } = await client.rpc("get_workspace_unit_email_invitation", { invite_token: token }).maybeSingle();
  if (error) throw new Error("Não foi possível consultar o convite.");
  return invitationSchema.safeParse(data).data ?? null;
}
