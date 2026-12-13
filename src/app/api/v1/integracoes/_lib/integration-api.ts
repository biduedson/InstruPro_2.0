import "server-only";

import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getPublicSupabaseEnvironment } from "@/lib/env";
import type { IntegrationResource } from "@/lib/integration-contract";
import { getSupabaseServerUrl } from "@/lib/supabase/server-url";

const responseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal(200), request_id: z.uuid(), items: z.array(z.unknown()), next_cursor: z.uuid().nullable() }),
  z.object({ status: z.literal(403), request_id: z.uuid() }),
  z.object({ status: z.literal(429), request_id: z.uuid(), retry_after: z.number().int().min(1).max(60) }),
  z.object({ status: z.literal(401) }), z.object({ status: z.literal(400) }),
]);
const schemas = {
  instrumentos: z.object({
    id: z.uuid(), tag: z.string(), description: z.string(), area: z.string(), manufacturer: z.string(),
    model: z.string(), variable: z.string(), unit: z.string(), operational_status: z.string().nullable(),
    last_calibration: z.iso.date().nullable(), next_calibration: z.iso.date().nullable(), last_result: z.string().nullable(),
  }),
  calibracoes: z.object({
    id: z.uuid(), instrument_id: z.uuid(), certificate_number: z.string(), execution_date: z.iso.date(),
    result: z.string(), max_error: z.number(),
  }),
  "ordens-servico": z.object({
    id: z.uuid(), number: z.number().int(), instrument_id: z.uuid(), title: z.string(), priority: z.string(),
    due_on: z.iso.date(), state: z.string(), calibration_id: z.uuid().nullable(),
  }),
};

export async function readIntegrationPage(
  credential: string, resource: IntegrationResource, query: { cursor: string | null; limit: number },
) {
  const environment = getPublicSupabaseEnvironment();
  const supabase = createClient(getSupabaseServerUrl(environment.NEXT_PUBLIC_SUPABASE_URL), environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) } });
  const result = await supabase.rpc("read_integration_v1", {
    bearer: credential, resource_name: resource, after_id: query.cursor, page_limit: query.limit,
  });
  if (result.error) return null;
  const checked = responseSchema.safeParse(result.data);
  if (!checked.success) return null;
  if (checked.data.status !== 200) return checked.data;

  const rows = z.array(schemas[resource]).safeParse(checked.data.items);
  return rows.success ? { ...checked.data, items: rows.data } : null;
}
