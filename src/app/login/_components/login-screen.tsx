"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useState } from "react";
import { getCompleteCertificateReturnPath } from "@/lib/certificate-verification-path";
import Image from "next/image";
import { ShieldCheck } from "lucide-react";
import { EmailPasswordForm } from "./email-password-form";
import { SignUpForm } from "./sign-up-form";
import { LoginBackground } from "./login-background";

type Props = {
  errorMessage: string | null;
  returnPath: string;
  hasDesktopImage: boolean;
  hasMobileImage: boolean;
};

export function LoginScreen({
  errorMessage,
  hasDesktopImage,
  hasMobileImage,
  returnPath,
}: Props) {
  const [showSignUp, setShowSignUp] = useState(false);

  return (
    <main className="dark relative flex min-h-svh items-center justify-center px-4 py-10">
      <LoginBackground
        hasDesktopImage={hasDesktopImage}
        hasMobileImage={hasMobileImage}
      />

      <Card className="relative w-full max-w-[420px] gap-0 bg-card/90 pt-0 shadow-2xl backdrop-blur-xl">
        <CardHeader className="gap-5 px-6 pt-7 sm:px-8">
          <div className="mx-auto w-full max-w-56 rounded-lg bg-white px-4 py-2.5">
            <Image
              src="/logo-calibsys.png"
              alt="CalibSys"
              width={2086}
              height={754}
              preload
              className="h-auto w-full"
            />
          </div>
          <Separator />
          <div className="space-y-1.5">
            <CardTitle>
              <h1 className="text-2xl font-semibold tracking-tight">
                {showSignUp ? "Crie sua conta" : "Acesse seu workspace"}
              </h1>
            </CardTitle>
            <CardDescription>
              {showSignUp
                ? "Cadastre-se para gerenciar instrumentos e calibrações."
                : returnPath === "/"
                  ? "Entre com seu e-mail e senha para continuar."
                  : getCompleteCertificateReturnPath(returnPath)
                    ? "Entre para abrir o certificado completo."
                    : "Entre para consultar a ficha do instrumento."}
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 px-6 py-6 sm:px-8">
          {errorMessage && (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}
          {showSignUp ? (
            <SignUpForm
              returnPath={returnPath}
              onSwitchToSignIn={() => setShowSignUp(false)}
            />
          ) : (
            <EmailPasswordForm
              returnPath={returnPath}
              onSwitchToSignUp={() => setShowSignUp(true)}
            />
          )}
        </CardContent>

        <CardFooter className="justify-center gap-2 px-6 py-4 text-xs text-muted-foreground">
          <ShieldCheck
            size={16}
            aria-hidden="true"
            className="shrink-0 text-primary"
          />
          <span>
            Ambiente protegido · cada conta acessa apenas seus registros
          </span>
        </CardFooter>
      </Card>
    </main>
  );
}
