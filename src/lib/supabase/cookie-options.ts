/**
 * Nome fixo do cookie de sessão do Supabase.
 *
 * Por padrão, o @supabase/ssr deriva o nome do cookie a partir do host da URL
 * de conexão. No Docker, o navegador usa `localhost:8000` enquanto o servidor
 * usa `http://kong:8000`, o que criaria cookies diferentes (`sb-localhost-*`
 * no navegador e `sb-kong-*` no servidor) e quebraria a sessão. Fixar o nome
 * garante que todas as camadas leiam e gravem o mesmo cookie.
 */
export const SUPABASE_COOKIE_OPTIONS = {
  name: "sb-instrupro-auth-token",
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;
