import { createServerClient } from "@supabase/ssr";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getProfileCompletionPath, isProfileComplete } from "@/lib/profile-completion-path";
import { getInstrumentReturnPath } from "@/lib/instrument-path";
import { getCompleteCertificateReturnPath } from "@/lib/certificate-verification-path";
import { getPublicSupabaseEnvironment } from "@/lib/env";
import { SUPABASE_COOKIE_OPTIONS } from "@/lib/supabase/cookie-options";
import { resolveWorkspaceRoute } from "@/lib/workspace-route-access";
import { getSupabaseServerUrl } from "@/lib/supabase/server-url";

const PUBLIC_PATHS = [
  "/login", "/auth/callback", "/convites", "/recuperar-senha", "/verificar-certificado",
  "/email-templates/recovery.html",
];

export async function updateSupabaseSession(
  request: NextRequest,
): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const isPublicPath = PUBLIC_PATHS.some(
    (publicPath) =>
      pathname === publicPath || pathname.startsWith(`${publicPath}/`),
  );

  // The integration handlers authenticate their own bearer credentials.
  if (isPublicPath || pathname.startsWith("/api/v1/integracoes/")) {
    return NextResponse.next({ request });
  }

  const environment = getPublicSupabaseEnvironment();
  const supabaseUrl = getSupabaseServerUrl(
    environment.NEXT_PUBLIC_SUPABASE_URL,
  );
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    supabaseUrl,
    environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: SUPABASE_COOKIE_OPTIONS,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
          Object.entries(headers ?? {}).forEach(([name, value]) => {
            response.headers.set(name, value);
          });
        },
      },
    },
  );
  const { data, error } = await supabase.auth.getUser();

  if (
    error &&
    !isAuthSessionMissingError(error) &&
    error.code !== "refresh_token_not_found"
  ) {
    throw error;
  }

  const isPrivateDownload = /^\/(?:ordens-servico\/[^/]+\/anexos\/[^/]+|padroes\/certificados\/[^/]+\/pdf)\/?$/.test(pathname);
  if (isPrivateDownload) return response;

  if (error || !data.user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    const returnPath = getInstrumentReturnPath(pathname) ?? getCompleteCertificateReturnPath(pathname);
    if (returnPath) loginUrl.searchParams.set("retorno", returnPath);
    const redirect = NextResponse.redirect(loginUrl);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }

  if (request.method === "GET" && pathname !== "/completar-perfil") {
    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("display_name, job_title, role").eq("id", data.user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile || !isProfileComplete(profile)) {
      const completion = NextResponse.redirect(new URL(getProfileCompletionPath(pathname + search), request.url));
      response.cookies.getAll().forEach((cookie) => completion.cookies.set(cookie));
      completion.headers.set("Cache-Control", "private, no-store");
      return completion;
    }

    const route = await resolveWorkspaceRoute(supabase, data.user.id, profile.role, new URL(request.url));
    if (route.status !== "allowed") {
      const result = route.status === "denied"
        ? NextResponse.rewrite(new URL("/acesso-indisponivel", request.url), { status: 404 })
        : NextResponse.redirect(new URL(route.destination, request.url));
      response.cookies.getAll().forEach((cookie) => result.cookies.set(cookie));
      result.headers.set("Cache-Control", "private, no-store");
      return result;
    }
  }

  return response;
}
