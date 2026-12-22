"use client";

import { useActionState, useId, useState } from "react";
import { UserPlus } from "lucide-react";
import type { RecordFormResult } from "@/components/shared/record-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

type Props = {
  roles: { label: string; description: string }[];
  defaultRole: string;
  action: (
    state: RecordFormResult,
    data: FormData,
  ) => Promise<RecordFormResult>;
};

export function UnitInviteForm({ roles, defaultRole, action }: Props) {
  const id = useId();
  const [role, setRole] = useState(defaultRole);
  const [feedback, submit, pending] = useActionState(action, null);

  return (
    <form action={submit} className="space-y-4">
      <Field>
        <FieldLabel htmlFor={id + "-email"}>
          E-mail da pessoa convidada
        </FieldLabel>
        <Input
          id={id + "-email"}
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={id + "-job-title"}>
          Cargo da pessoa convidada
        </FieldLabel>
        <Input
          id={id + "-job-title"}
          name="jobTitle"
          autoComplete="off"
          required
          maxLength={100}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={id + "-role"}>Papel na unidade</FieldLabel>
        <NativeSelect
          id={id + "-role"}
          name="role"
          value={role}
          onChange={(event) => setRole(event.target.value)}
          aria-describedby={id + "-description"}
          className="w-full"
        >
          {roles.map(({ label }) => (
            <NativeSelectOption key={label} value={label}>
              {label === defaultRole ? label + " (padrão)" : label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldDescription id={id + "-description"} aria-live="polite">
          {roles.find((option) => option.label === role)?.description}
        </FieldDescription>
      </Field>
      {feedback && (
        <Alert
          variant={feedback.status === "error" ? "destructive" : "default"}
          role={feedback.status === "error" ? "alert" : "status"}
        >
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" disabled={pending}>
        <UserPlus aria-hidden="true" />{" "}
        {pending ? "Enviando…" : "Enviar convite"}
      </Button>
    </form>
  );
}
