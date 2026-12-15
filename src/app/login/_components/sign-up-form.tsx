"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { LogIn, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { signUpWithEmail } from "../_actions/authenticate";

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
      setErrorMessage(parsed.error.issues[0]?.message ?? "Confira os dados informados.");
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
      <Field className="gap-2">
        <FieldLabel htmlFor="email">
          E-mail
        </FieldLabel>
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
        <FieldLabel htmlFor="password">
          Senha
        </FieldLabel>
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          required
          value={form.password}
          onChange={(event) =>
            setForm((current) => ({ ...current, password: event.target.value }))
          }
          className="h-10"
        />
      </Field>

      <Field className="gap-2">
        <FieldLabel htmlFor="confirmPassword">
          Confirmar senha
        </FieldLabel>
        <Input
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
          className="h-10"
        />
      </Field>

      {errorMessage ? (
        <Alert variant="destructive"><AlertDescription>
          {errorMessage}
        </AlertDescription></Alert>
      ) : null}

      {successMessage ? (
        <Alert role="status"><AlertDescription className="text-success">
          {successMessage}
        </AlertDescription></Alert>
      ) : null}

      <Button
        type="submit"
        size="lg"
        disabled={isLoading}
        className="mt-1 h-10 w-full"
      >
        <UserPlus aria-hidden="true" />
        {isLoading ? "Criando conta…" : "Criar conta"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        Já tem uma conta?{" "}
        <Button
          type="button"
          variant="link"
          size="sm"
          onClick={onSwitchToSignIn}
        >
          <LogIn aria-hidden="true" />
          Entrar
        </Button>
      </p>
    </form>
  );
}
