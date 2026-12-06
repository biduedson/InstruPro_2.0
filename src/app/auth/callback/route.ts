import { NextResponse } from "next/server";
import { getPublicSupabaseEnvironment } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request): Promise<NextResponse> {
  const environment = getPublicSupabaseEnvironment();
  const code = new URL(request.url).searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(
      new URL("/login?error=oauth_callback", environment.NEXT_PUBLIC_SITE_URL),
    );
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      new URL("/login?error=oauth_callback", environment.NEXT_PUBLIC_SITE_URL),
    );
  }

  return NextResponse.redirect(new URL("/", environment.NEXT_PUBLIC_SITE_URL));
}
