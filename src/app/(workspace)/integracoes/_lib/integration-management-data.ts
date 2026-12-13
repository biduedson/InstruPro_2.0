import "server-only";

import { z } from "zod";
import { integrationResource, integrationScope } from "@/lib/integration-contract";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const credentialSchema = z.object({
  id: z.uuid(), label: z.string(), scopes: z.array(integrationScope),
  created_at: z.iso.datetime({ offset: true }), expires_at: z.iso.datetime({ offset: true }),
  revoked_at: z.iso.datetime({ offset: true }).nullable(),
});
const requestSchema = z.object({
  id: z.uuid(), credential_id: z.uuid(), resource: integrationResource,
  status: z.union([z.literal(200), z.literal(403), z.literal(429)]),
  records_returned: z.number().int().nonnegative(), requested_at: z.iso.datetime({ offset: true }),
});

export type IntegrationCredential = z.infer<typeof credentialSchema>;
export type IntegrationRequest = z.infer<typeof requestSchema>;

export async function getIntegrationManagement(unitId: string) {
  const supabase = await createSupabaseServerClient();
  const [credentials, calls] = await Promise.all([
    supabase.from("integration_credentials").select("id, label, scopes, created_at, expires_at, revoked_at")
      .eq("workspace_unit_id", unitId).order("created_at", { ascending: false }),
    supabase.from("integration_requests").select("id, credential_id, resource, status, records_returned, requested_at")
      .eq("workspace_unit_id", unitId).order("requested_at", { ascending: false }).order("id").limit(50),
  ]);
  if (credentials.error || calls.error) return null;
  return { asOf: Date.now(), credentials: z.array(credentialSchema).parse(credentials.data), calls: z.array(requestSchema).parse(calls.data) };
}
