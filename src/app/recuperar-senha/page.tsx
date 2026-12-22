import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, KeyRound } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { authEmailToken } from "@/lib/supabase/email-token";
import {
  requestPasswordRecovery,
  resetPassword,
} from "./_actions/password-recovery";
import { PasswordRecoveryForm } from "./_components/password-recovery-form";

export const metadata: Metadata = {
  title: "Recuperar senha | CalibSys",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ token?: string | string[] }> };

export default async function PasswordRecoveryPage({ searchParams }: Props) {
  const { token } = await searchParams;
  const recovery = authEmailToken.safeParse(token);

  return (
    <main className="grid min-h-svh place-items-center bg-muted/35 px-4 py-8">
      <Card className="w-full max-w-lg shadow-sm">
        <CardHeader>
          <div className="mb-3 flex items-center gap-3">
            <Image
              src="/calibsys-emblem.png"
              alt=""
              width={48}
              height={48}
              className="size-12 object-contain"
            />
            <span className="text-xl font-semibold">CalibSys</span>
          </div>
          <CardTitle>
            <h1 className="text-2xl">
              {recovery.success ? "Defina uma nova senha" : "Recuperar senha"}
            </h1>
          </CardTitle>
          <CardDescription>
            {recovery.success
              ? "Escolha a senha que você vai usar no próximo acesso."
              : "Informe o e-mail da sua conta para receber o link de recuperação."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {token !== undefined && !recovery.success && (
            <Alert variant="destructive">
              <AlertDescription>
                Link inválido. Solicite um novo link abaixo.
              </AlertDescription>
            </Alert>
          )}
          {recovery.success ? (
            <>
              <PasswordRecoveryForm
                mode="reset"
                action={resetPassword.bind(null, recovery.data)}
              />
              <Button
                variant="link"
                className="h-auto p-0"
                render={<Link href="/recuperar-senha" />}
              >
                <KeyRound aria-hidden="true" /> Solicitar outro link
              </Button>
            </>
          ) : (
            <>
              <PasswordRecoveryForm
                mode="request"
                action={requestPasswordRecovery}
              />
              <Button
                variant="link"
                className="h-auto p-0"
                render={<Link href="/login" />}
              >
                <ArrowLeft aria-hidden="true" /> Voltar ao login
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
