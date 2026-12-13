"use client";

import { LogIn, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { signInWithEmail } from "../_actions/authenticate";

const loginSchema = z.object({
  email: z.email("Invalid email address."),
  password: z.string().min(6, "Password must have at least 6 characters."),
});

type LoginForm = z.infer<typeof loginSchema>;

type Props = {
  onSwitchToSignUp: () => void;
  returnPath: string;
};

export function EmailPasswordForm({ onSwitchToSignUp, returnPath }: Props) {
  const router = useRouter();
  const [form, setForm] = useState<LoginForm>({ email: "", password: "" });
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = loginSchema.safeParse(form);
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? "Invalid data.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const result = await signInWithEmail(parsed.data);
      if (result.status === "error") {
        setErrorMessage(result.message);
        return;
      }

      router.replace(returnPath);
      router.refresh();
    } catch {
      setErrorMessage("Could not sign in. Try again.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={signIn} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="email" className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">
          E-mail
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={(event) =>
            setForm((current) => ({ ...current, email: event.target.value }))
          }
          className="w-full rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 outline-none transition-colors focus:border-[#2f8fe0]/70 focus:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-[#2f8fe0]/30"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="password" className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">
          Senha
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={form.password}
          onChange={(event) =>
            setForm((current) => ({ ...current, password: event.target.value }))
          }
          className="w-full rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 outline-none transition-colors focus:border-[#2f8fe0]/70 focus:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-[#2f8fe0]/30"
        />
      </div>

      {errorMessage ? (
        <p className="rounded-lg border border-[#e06868]/30 bg-[#e06868]/10 p-3 text-sm text-[#ff9b9b]" role="alert">
          {errorMessage}
        </p>
      ) : null}

      <Button
        type="submit"
        size="lg"
        disabled={isLoading}
        className="mt-1 w-full rounded-lg bg-gradient-to-b from-[#3a9df0] to-[#1e6fc4] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(46,143,224,0.8)] transition-all hover:from-[#48a6f5] hover:to-[#2479cf] focus-visible:ring-2 focus-visible:ring-[#4aa3e8]/60 focus-visible:outline-none disabled:opacity-60"
      >
        <LogIn aria-hidden="true" />
        {isLoading ? "Entrando…" : "Entrar"}
      </Button>

      <p className="pt-1 text-center text-xs text-white/40">
        Ainda não tem conta?{" "}
        <Button
          type="button"
          variant="link"
          size="sm"
          onClick={onSwitchToSignUp}
          className="text-sm font-medium text-[#5cb0f0] underline-offset-4 hover:underline"
        >
          <UserPlus aria-hidden="true" />
          Criar conta
        </Button>
      </p>
    </form>
  );
}
