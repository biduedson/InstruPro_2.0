import { redirect } from "next/navigation";
import { signOut } from "@/app/_actions/sign-out";
import { getAuthenticatedUser } from "@/lib/supabase/auth";

export default async function Home() {
  const user = await getAuthenticatedUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-5 py-10">
      <section className="w-full max-w-2xl rounded-xl border border-border bg-card p-8 shadow-sm">
        <p className="text-sm font-medium uppercase tracking-[0.16em] text-primary">
          Sessão autenticada
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">
          Bem-vindo ao InstruPro 2.0
        </h1>
        <p className="mt-3 text-muted-foreground">
          Você entrou como {user.email ?? "usuário Google"}.
        </p>
        <p className="mt-6 text-sm leading-6 text-muted-foreground">
          A autenticação Google está configurada. As telas de gestão serão
          adicionadas nas próximas etapas.
        </p>
        <form action={signOut} className="mt-8">
          <button
            type="submit"
            className="rounded-md border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent"
          >
            Sair da conta
          </button>
        </form>
      </section>
    </main>
  );
}
