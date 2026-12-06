import type { Metadata } from "next";
import { LockKeyhole } from "lucide-react";
import { z } from "zod";
import { GoogleSignInButton } from "./_components/google-sign-in-button";

const loginQuerySchema = z.object({
  error: z.enum(["oauth_callback"]).optional(),
});

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = {
  title: "Acessar | InstruPro 2.0",
  description: "Acesse o InstruPro 2.0 usando sua conta Google.",
};

export default async function LoginPage({
  searchParams,
}: LoginPageProps) {
  const query = loginQuerySchema.safeParse(await searchParams);
  const errorMessage = query.success
    ? query.data.error
      ? "Não foi possível concluir o acesso com Google. Tente novamente."
      : null
    : "O link de acesso está inválido. Inicie o login novamente.";

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-5 py-10">
      <section className="w-full max-w-[400px] rounded-xl border border-border bg-card p-7 shadow-sm sm:p-8">
        <div
          aria-hidden="true"
          className="mb-5 grid size-8 place-items-center rounded-md bg-accent text-primary"
        >
          <LockKeyhole size={20} />
        </div>
        <h1 className="text-[26px] font-semibold tracking-tight">
          Acesse seu workspace
        </h1>
        <p className="mb-6 mt-2 text-sm leading-6 text-muted-foreground">
          INSTRUPRO 2.0 · Tecnologia, precisão e gestão.
        </p>
        {errorMessage ? (
          <p
            className="mb-4 rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-danger"
            role="alert"
          >
            {errorMessage}
          </p>
        ) : null}
        <GoogleSignInButton />
        <p className="mt-5 text-center text-xs leading-5 text-muted-foreground">
          O acesso é feito exclusivamente pela sua conta Google.
        </p>
      </section>
    </main>
  );
}
