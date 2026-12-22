"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { KeyRound, LogIn, UserPlus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { signInWithEmail } from "../_actions/authenticate";

const loginSchema = z.object({
  email: z.email("Informe um e-mail válido."),
  password: z.string().min(6, "A senha precisa ter ao menos 6 caracteres."),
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
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Confira os dados informados.",
      );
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
      setErrorMessage("Não foi possível entrar. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={signIn} className="space-y-4">
      <Field className="gap-2">
        <FieldLabel htmlFor="email">E-mail</FieldLabel>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={(event) =>
            setForm((current) => ({ ...current, email: event.target.value }))
          }
          className="h-10"
        />
      </Field>

      <Field className="gap-2">
        <FieldLabel htmlFor="password">Senha</FieldLabel>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={form.password}
          onChange={(event) =>
            setForm((current) => ({ ...current, password: event.target.value }))
          }
          className="h-10"
        />
      </Field>

      <div className="flex justify-end">
        <Button
          variant="link"
          size="sm"
          className="h-auto p-0"
          render={<Link href="/recuperar-senha" />}
        >
          <KeyRound aria-hidden="true" /> Esqueci minha senha
        </Button>
      </div>

      {errorMessage ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <Button
        type="submit"
        size="lg"
        disabled={isLoading}
        className="mt-1 h-10 w-full"
      >
        <LogIn aria-hidden="true" />
        {isLoading ? "Entrando…" : "Entrar"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        Ainda não tem conta?{" "}
        <Button
          type="button"
          variant="link"
          size="sm"
          onClick={onSwitchToSignUp}
        >
          <UserPlus aria-hidden="true" />
          Criar conta
        </Button>
      </p>
    </form>
  );
}
