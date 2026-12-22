"use client";

import { useActionState, useId } from "react";
import { ArrowRight } from "lucide-react";
import type { RecordFormResult } from "@/components/shared/record-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type Props = {
  newAccount: boolean;
  signedIn: boolean;
  firstOwner?: boolean;
  action: (
    state: RecordFormResult,
    data: FormData,
  ) => Promise<RecordFormResult>;
};

export function AcceptInvitationForm({
  newAccount,
  signedIn,
  firstOwner = false,
  action,
}: Props) {
  const id = useId();
  const [result, submit, pending] = useActionState(action, null);

  return (
    <form action={submit} className="space-y-4">
      {newAccount && (
        <Field>
          <FieldLabel htmlFor={id + "-name"}>Nome de exibição</FieldLabel>
          <Input
            id={id + "-name"}
            name="displayName"
            autoComplete="name"
            required
            maxLength={100}
          />
        </Field>
      )}
      {(newAccount || !signedIn) && (
        <Field>
          <FieldLabel htmlFor={id + "-password"}>
            {newAccount ? "Crie uma senha" : "Senha da conta convidada"}
          </FieldLabel>
          <Input
            id={id + "-password"}
            type="password"
            name="password"
            required
            minLength={newAccount ? 8 : undefined}
            maxLength={128}
            autoComplete={newAccount ? "new-password" : "current-password"}
          />
          {newAccount && (
            <FieldDescription>Use pelo menos 8 caracteres.</FieldDescription>
          )}
        </Field>
      )}
      {newAccount && (
        <Field>
          <FieldLabel htmlFor={id + "-confirmation"}>Repita a senha</FieldLabel>
          <Input
            id={id + "-confirmation"}
            type="password"
            name="passwordConfirmation"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
          />
        </Field>
      )}
      {result && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{result.message}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending
          ? "Confirmando…"
          : firstOwner
            ? "Ativar minha conta"
            : "Aceitar convite"}{" "}
        <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}
