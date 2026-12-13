"use client";

import { LogIn, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { signUpWithEmail } from "../_actions/authenticate";

const inputClassName =
  "w-full rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 outline-none transition-colors focus:border-[#2f8fe0]/70 focus:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-[#2f8fe0]/30";

const signUpSchema = z.object({
  email: z.email("Informe um e-mail válido."),
  password: z.string().min(6, "A senha precisa ter ao menos 6 caracteres."),
  confirmPassword: z.string(),
});

type SignUpForm = z.infer<typeof signUpSchema>;

type Props = {
  onSwitchToSignIn: () => void;
  returnPath: string;
};

export function SignUpForm({ onSwitchToSignIn, returnPath }: Props) {
  const router = useRouter();
  const [form, setForm] = useState<SignUpForm>({
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function signUp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = signUpSchema.safeParse(form);
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? "Invalid data.");
      return;
    }
    if (parsed.data.password !== parsed.data.confirmPassword) {
      setErrorMessage("As senhas não coincidem.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const result = await signUpWithEmail({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (result.status === "error") {
        setErrorMessage(result.message);
      } else if (result.authenticated) {
        router.replace(returnPath);
        router.refresh();
      } else if (result.message) {
        setSuccessMessage(result.message);
      } else {
        onSwitchToSignIn();
      }
    } catch {
      setErrorMessage("Não foi possível criar a conta. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={signUp} className="space-y-4">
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
          className={inputClassName}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="password" className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">
          Senha
        </label>
        <input
          id="password"
          type="password"
          autoComplete="new-password"
          required
          value={form.password}
          onChange={(event) =>
            setForm((current) => ({ ...current, password: event.target.value }))
          }
          className={inputClassName}
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="confirmPassword"
          className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50"
        >
          Confirmar senha
        </label>
        <input
          id="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          value={form.confirmPassword}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              confirmPassword: event.target.value,
            }))
          }
          className={inputClassName}
        />
      </div>

      {errorMessage ? (
        <p className="rounded-lg border border-[#e06868]/30 bg-[#e06868]/10 p-3 text-sm text-[#ff9b9b]" role="alert">
          {errorMessage}
        </p>
      ) : null}

      {successMessage ? (
        <p className="rounded-lg border border-[#39c483]/30 bg-[#39c483]/10 p-3 text-sm text-[#7fe0b4]" role="status">
          {successMessage}
        </p>
      ) : null}

      <Button
        type="submit"
        size="lg"
        disabled={isLoading}
        className="mt-1 w-full rounded-lg bg-gradient-to-b from-[#3a9df0] to-[#1e6fc4] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(46,143,224,0.8)] transition-all hover:from-[#48a6f5] hover:to-[#2479cf] focus-visible:ring-2 focus-visible:ring-[#4aa3e8]/60 focus-visible:outline-none disabled:opacity-60"
      >
        <UserPlus aria-hidden="true" />
        {isLoading ? "Criando conta…" : "Criar conta"}
      </Button>

      <p className="pt-1 text-center text-xs text-white/40">
        Já tem uma conta?{" "}
        <Button
          type="button"
          variant="link"
          size="sm"
          onClick={onSwitchToSignIn}
          className="text-sm font-medium text-[#5cb0f0] underline-offset-4 hover:underline"
        >
          <LogIn aria-hidden="true" />
          Entrar
        </Button>
      </p>
    </form>
  );
}
