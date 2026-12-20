import type { Metadata } from "next";
import { existsSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { getInstrumentReturnPath } from "@/lib/instrument-path";
import { getCompleteCertificateReturnPath } from "@/lib/certificate-verification-path";
import { LoginScreen } from "./_components/login-screen";

const loginQuerySchema = z.object({
  error: z
    .enum(["invalid_credentials", "email_not_confirmed", "signup_error"])
    .optional(),
  message: z.string().optional(),
});

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = {
  title: "Entrar | CalibSys",
  description: "Acesse o CalibSys com seu e-mail e senha.",
};

function mapError(error: string | undefined): string | null {
  switch (error) {
    case "invalid_credentials":
      return "E-mail ou senha inválidos.";
    case "email_not_confirmed":
      return "Confirme seu e-mail antes de entrar.";
    case "signup_error":
      return "Não foi possível criar a conta. Tente novamente.";
    default:
      return null;
  }
}

function hasLoginImage(fileName: string): boolean {
  return existsSync(path.join(process.cwd(), "public", "login", fileName));
}

export default async function LoginPage({
  searchParams,
}: LoginPageProps) {
  const params = await searchParams;
  const query = loginQuerySchema.safeParse(params);
  const errorMessage = query.success
    ? query.data.error
      ? mapError(query.data.error)
      : query.data.message ?? null
    : "Link de acesso inválido. Inicie o login novamente.";

  return (
    <LoginScreen
      errorMessage={errorMessage}
      returnPath={getInstrumentReturnPath(params.retorno) ?? getCompleteCertificateReturnPath(params.retorno) ?? "/"}
      hasDesktopImage={hasLoginImage("desktop.png")}
      hasMobileImage={hasLoginImage("mobile.png")}
    />
  );
}
