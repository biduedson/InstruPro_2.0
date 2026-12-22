"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserPlus } from "lucide-react";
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
  const [showPassword, setShowPassword] = useState(false);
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
        <div className="relative">
          <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            id="email"
            type="email"
            placeholder="nome@empresa.com.br"
            autoComplete="email"
            required
            value={form.email}
            onChange={(event) =>
              setForm((current) => ({ ...current, email: event.target.value }))
            }
            className="h-12 pl-10"
          />
        </div>
      </Field>

      <Field className="gap-2">
        <FieldLabel htmlFor="password">Senha</FieldLabel>
        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder="Digite sua senha"
            autoComplete="current-password"
            required
            value={form.password}
            onChange={(event) =>
              setForm((current) => ({ ...current, password: event.target.value }))
            }
            className="h-12 pr-12 pl-10"
          />
          <Button type="button" variant="ghost" size="icon-lg" onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} aria-controls="password"
            className="absolute top-1/2 right-0.5 -translate-y-1/2 text-muted-foreground">
            {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </Button>
        </div>
      </Field>
      <div>
        <Button
          variant="link"
          size="sm"
          className="min-h-11 px-0"
          render={<Link href="/recuperar-senha" />}
        >
          Esqueci minha senha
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
        className="w-full"
      >
        {isLoading ? "Entrando…" : "Entrar"}
        <ArrowRight aria-hidden="true" />
      </Button>

      <p className="text-sm text-muted-foreground">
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
