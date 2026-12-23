"use client";

import { useState } from "react";
import { LockKeyhole } from "lucide-react";
import { AccessBrand } from "@/components/shared/access-brand";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getCompleteCertificateReturnPath } from "@/lib/certificate-verification-path";
import { EmailPasswordForm } from "./email-password-form";
import { SignUpForm } from "./sign-up-form";
import { LoginBackground } from "./login-background";

type Props = { errorMessage: string | null; returnPath: string };

export function LoginScreen({ errorMessage, returnPath }: Props) {
  const [showSignUp, setShowSignUp] = useState(false);
  const description = showSignUp
    ? "Cadastre-se para gerenciar instrumentos e calibrações."
    : returnPath === "/"
      ? "Entre com seu e-mail e senha para continuar."
      : getCompleteCertificateReturnPath(returnPath)
        ? "Entre para abrir o certificado completo."
        : "Entre para consultar a ficha do instrumento.";

  return (
    <main className="grid min-h-svh text-foreground lg:grid-cols-[minmax(0,0.91fr)_minmax(0,1fr)]">
      <LoginBackground />
      <div className="flex min-w-0 flex-col items-center gap-6 bg-card px-5 py-6 sm:px-9 lg:justify-between lg:gap-8 lg:py-10">
        <header className="flex w-full max-w-[425px] items-center justify-between gap-3">
          <div className="lg:hidden"><AccessBrand /></div>
          <p className="hidden text-sm text-muted-foreground lg:block">CalibSys / Área de trabalho</p>
          <ThemeToggle variant="outline" />
        </header>
        <div className="grid w-full max-w-[425px] gap-5">
          <div className="space-y-1.5 rounded-xl bg-sidebar p-4 text-sidebar-foreground lg:hidden">
            <p className="font-mono text-xs uppercase text-[#a5edd8]">Gestão metrológica</p>
            <p className="text-xl font-extrabold tracking-tight">Calibração sem perder o prazo.</p>
            <p className="text-sm text-[#c3d5dd]">Instrumentos, planejamento e certificados em um só lugar.</p>
          </div>
          <section aria-labelledby="login-title" className="space-y-5">
            <div className="space-y-2">
              <p className="flex items-center gap-2 font-mono text-xs uppercase text-primary">
                <LockKeyhole aria-hidden="true" className="size-4" /> Acesso ao sistema
              </p>
              <h1 id="login-title" className="text-[clamp(1.875rem,3vw,2.625rem)] leading-tight font-extrabold tracking-tight">
                {showSignUp ? "Crie sua conta" : "Acesse o CalibSys"}
              </h1>
              <p className="text-sm text-muted-foreground">{description}</p>
            </div>
            {errorMessage && <Alert variant="destructive"><AlertDescription>{errorMessage}</AlertDescription></Alert>}
            {showSignUp ? (
              <SignUpForm returnPath={returnPath} onSwitchToSignIn={() => setShowSignUp(false)} />
            ) : (
              <EmailPasswordForm returnPath={returnPath} onSwitchToSignUp={() => setShowSignUp(true)} />
            )}
          </section>
        </div>
        <footer className="mt-auto w-full max-w-[425px] pt-2 text-xs text-muted-foreground lg:mt-0">
          CalibSys · Gestão de instrumentos e calibrações
        </footer>
      </div>
    </main>
  );
}
