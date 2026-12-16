import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getPublicSupabaseEnvironment } from "@/lib/env";
import { getSupabaseServerUrl } from "./server-url";

export function createStatelessSupabaseClient(key?: string) {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } = getPublicSupabaseEnvironment();
  return createClient(getSupabaseServerUrl(NEXT_PUBLIC_SUPABASE_URL), key ?? NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}
