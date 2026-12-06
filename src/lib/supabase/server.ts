import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicSupabaseEnvironment } from "@/lib/env";
import { getSupabaseServerUrl } from "@/lib/supabase/server-url";

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const environment = getPublicSupabaseEnvironment();
  const supabaseUrl = getSupabaseServerUrl(
    environment.NEXT_PUBLIC_SUPABASE_URL,
  );

  return createServerClient(
    supabaseUrl,
    environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        },
      },
    },
  );
}
