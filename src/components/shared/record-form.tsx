"use client";

import { Save } from "lucide-react";
import { startTransition, useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
export type RecordFormResult = { status: "success" | "error"; message: string } | null;

export type RecordFormField = {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "url" | "textarea";
  value?: string | number | null;
  options?: readonly string[];
  optional?: boolean;
  maxLength?: number;
};

type Props = {
  fields: readonly RecordFormField[];
  action: (state: RecordFormResult, form: FormData) => Promise<RecordFormResult>;
  submitLabel: string;
  idPrefix: string;
  children?: ReactNode;
};

export function RecordForm({ fields, action, submitLabel, idPrefix, children }: Props) {
  const [feedback, submit, pending] = useActionState(action, null);
  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      startTransition(() => submit(data));
    }} className="space-y-4">
      <FieldGroup className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((field) => {
          const id = `${idPrefix}-${field.name}`;
          const props = {
            id, name: field.name, required: !field.optional,
            defaultValue: field.value ?? "",
          };
          return (
            <Field key={field.name}>
              <FieldLabel htmlFor={id}>{field.label}</FieldLabel>
              {field.options ? (
                <NativeSelect {...props} className="w-full [&>select]:h-10">{field.options.map((option) => <NativeSelectOption key={option}>{option}</NativeSelectOption>)}</NativeSelect>
              ) : field.type === "textarea" ? (
                <Textarea {...props} rows={3} maxLength={field.maxLength} />
              ) : (
                <Input {...props} className="h-10" type={field.type ?? "text"} maxLength={field.maxLength}
                  step={field.type === "number" ? "any" : undefined} />
              )}
            </Field>
          );
        })}
      </FieldGroup>
      {children}
      {feedback && <Alert variant={feedback.status === "error" ? "destructive" : "default"} role={feedback.status === "error" ? "alert" : "status"}>
        <AlertDescription>{feedback.message}</AlertDescription>
      </Alert>}
      <Button type="submit" disabled={pending}><Save aria-hidden="true" />{pending ? "Salvando…" : submitLabel}</Button>
    </form>
  );
}
