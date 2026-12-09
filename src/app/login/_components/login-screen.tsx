"use client";

import { useState } from "react";
import { LockKeyhole, Mail } from "lucide-react";
import { EmailPasswordForm } from "./email-password-form";
import { SignUpForm } from "./sign-up-form";
import { LoginBackground } from "./login-background";

type Props = {
  errorMessage: string | null;
  hasDesktopImage: boolean;
  hasMobileImage: boolean;
};

export function LoginScreen({ errorMessage, hasDesktopImage, hasMobileImage }: Props) {
  const [showSignUp, setShowSignUp] = useState(false);

  return (
    <main className="relative flex min-h-svh items-center justify-center px-5 py-10">
      <LoginBackground hasDesktopImage={hasDesktopImage} hasMobileImage={hasMobileImage} />
      <section className="relative w-full max-w-[400px] rounded-xl border border-border bg-card p-7 shadow-sm sm:p-8">
        <div
          aria-hidden="true"
          className="mb-5 grid size-8 place-items-center rounded-md bg-accent text-primary"
        >
          <LockKeyhole size={20} />
        </div>
        <h1 className="text-[26px] font-semibold tracking-tight">
          {showSignUp ? "Create an account" : "Sign in to your workspace"}
        </h1>
        <p className="mb-6 mt-2 text-sm leading-6 text-muted-foreground">
          INSTRUPRO 2.0 · Technology, precision and management.
        </p>
        {errorMessage ? (
          <p
            className="mb-4 rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-danger"
            role="alert"
          >
            {errorMessage}
          </p>
        ) : null}
        {showSignUp ? (
          <SignUpForm onSwitchToSignIn={() => setShowSignUp(false)} />
        ) : (
          <EmailPasswordForm onSwitchToSignUp={() => setShowSignUp(true)} />
        )}
        <p className="mt-5 text-center text-xs leading-5 text-muted-foreground">
          Access is made with your email address and password.
        </p>
        <footer className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
          <Mail size={12} aria-hidden="true" />
          <span>support@instrupro.local</span>
        </footer>
      </section>
    </main>
  );
}
