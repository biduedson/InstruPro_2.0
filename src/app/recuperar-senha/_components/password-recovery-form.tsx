"use client";

import { ArrowRight, Mail, RotateCcw } from "lucide-react";
import { useActionState, useId } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { RecordFormResult } from "@/components/shared/record-form";
import Link from "next/link";

type Props = {
  mode: "request" | "reset";
  action: (
    state: RecordFormResult,
    form: FormData,
  ) => Promise<RecordFormResult>;
};

export function PasswordRecoveryForm({ mode, action }: Props) {
  const id = useId();
  const [result, submit, pending] = useActionState(action, null);
  const reset = mode === "reset";
  const completed = reset && result?.status === "success";

  return (
    <form action={submit} className="space-y-4">
      {!completed &&
        (reset ? (
          <>
            <Field>
              <FieldLabel htmlFor={id + "-password"}>Nova senha</FieldLabel>
              <Input
                id={id + "-password"}
                name="password"
                type="password"
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                required
              />
              <FieldDescription>Use pelo menos 8 caracteres.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor={id + "-confirmation"}>
                Repita a nova senha
              </FieldLabel>
              <Input
                id={id + "-confirmation"}
                name="passwordConfirmation"
                type="password"
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                required
              />
            </Field>
          </>
        ) : (
          <Field>
            <FieldLabel htmlFor={id + "-email"}>E-mail da conta</FieldLabel>
            <Input
              id={id + "-email"}
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              required
            />
          </Field>
        ))}
      {result && (
        <Alert
          variant={result.status === "error" ? "destructive" : "default"}
          role={result.status === "error" ? "alert" : "status"}
        >
          <AlertDescription>{result.message}</AlertDescription>
        </Alert>
      )}
      {completed ? (
        <Button className="w-full" render={<Link href="/login" />}>
          Ir para o login <ArrowRight aria-hidden="true" />
        </Button>
      ) : (
        <Button type="submit" className="w-full" disabled={pending}>
          {reset ? (
            <RotateCcw aria-hidden="true" />
          ) : (
            <Mail aria-hidden="true" />
          )}
          {pending ? "Aguarde…" : reset ? "Redefinir senha" : "Enviar link"}
        </Button>
      )}
    </form>
  );
}
