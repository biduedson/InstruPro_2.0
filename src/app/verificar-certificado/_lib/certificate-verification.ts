import "server-only";

import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getPublicSupabaseEnvironment } from "@/lib/env";
import { getSupabaseServerUrl } from "@/lib/supabase/server-url";

const verificationSchema = z.object({
  certificate_number: z.string(), revision: z.number().int().positive(), signed_on: z.iso.date(),
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/), revision_status: z.enum(["current", "substituted"]),
});
export type VerifiedCertificate = z.infer<typeof verificationSchema>;
type Verification = { record: VerifiedCertificate | null; unavailable: boolean };

export async function getCertificateVerification(code: string): Promise<Verification> {
  const environment = getPublicSupabaseEnvironment();
  const supabase = createClient(
    getSupabaseServerUrl(environment.NEXT_PUBLIC_SUPABASE_URL), environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) } },
  );
  const result = await supabase.rpc("verify_calibration_certificate", { verification_code: code }).maybeSingle();
  if (result.error) return { record: null, unavailable: true };
  if (!result.data) return { record: null, unavailable: false };
  const parsed = verificationSchema.safeParse(result.data);
  return parsed.success ? { record: parsed.data, unavailable: false } : { record: null, unavailable: true };
}
