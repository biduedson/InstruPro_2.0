"use client";

import { useState } from "react";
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

export function LoginScreen({ errorMessage, hasDesktopImage, hasMobileImage, returnPath }: Props) {
  const [showSignUp, setShowSignUp] = useState(false);

  return (
    <main className="relative flex min-h-svh items-center justify-center px-4 py-10 sm:px-5">
      <LoginBackground hasDesktopImage={hasDesktopImage} hasMobileImage={hasMobileImage} />

      <section className="relative w-full max-w-[420px] overflow-hidden rounded-2xl border border-white/10 bg-[#0e1726]/80 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.75)] backdrop-blur-xl">
        <div className="h-px w-full bg-gradient-to-r from-transparent via-[#2f8fe0] to-transparent" aria-hidden="true" />

        <div className="px-7 pt-8 pb-7 sm:px-9 sm:pt-9">
          <div className="flex flex-col items-center text-center">
            <span className="block w-full max-w-[250px] rounded-xl bg-white px-4 py-2.5 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.6)]">
              <Image
                src="/logo-calibsys.png"
                alt="CalibSys"
                width={2086}
                height={754}
                preload
                className="h-auto w-full"
              />
            </span>
            <p className="mt-3 text-[10px] font-medium tracking-[0.32em] text-white/45">
              CALIBRAÇÃO · INSTRUMENTAÇÃO · PRECISÃO
            </p>
          </div>

          <div className="mt-8 mb-7 h-px w-full bg-white/10" aria-hidden="true" />

          <h1 className="text-[22px] font-semibold tracking-tight text-white">
            {showSignUp ? "Crie sua conta" : "Acesse seu workspace"}
          </h1>
          <p className="mt-1.5 mb-6 text-sm leading-6 text-white/55">
            {showSignUp
              ? "Cadastre-se para gerenciar instrumentos e calibrações."
              : returnPath === "/" ? "Entre com seu e-mail e senha para continuar."
                : "Entre para consultar a ficha do instrumento."}
          </p>

          {errorMessage ? (
            <p
              className="mb-5 rounded-lg border border-[#e06868]/30 bg-[#e06868]/10 p-3 text-sm text-[#ff9b9b]"
              role="alert"
            >
              {errorMessage}
            </p>
          ) : null}

          {showSignUp ? (
            <SignUpForm returnPath={returnPath} onSwitchToSignIn={() => setShowSignUp(false)} />
          ) : (
            <EmailPasswordForm returnPath={returnPath} onSwitchToSignUp={() => setShowSignUp(true)} />
          )}
        </div>

        <footer className="flex items-center justify-center gap-2 border-t border-white/10 bg-black/20 px-7 py-4 text-[11px] text-white/40">
          <ShieldCheck size={13} aria-hidden="true" className="text-[#4aa3e8]" />
          <span>Ambiente protegido · cada conta acessa apenas seus registros</span>
        </footer>
      </section>
    </main>
  );
}
