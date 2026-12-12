"use client";

import { Save } from "lucide-react";
import { startTransition, useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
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

const style = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring";

export function RecordForm({ fields, action, submitLabel, idPrefix, children }: Props) {
  const [feedback, submit, pending] = useActionState(action, null);
  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      startTransition(() => submit(data));
    }} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((field) => {
          const id = `${idPrefix}-${field.name}`;
          const props = {
            id, name: field.name, required: !field.optional,
            defaultValue: field.value ?? "", className: style,
          };
          return (
            <div key={field.name} className="space-y-1.5">
              <label htmlFor={id} className="text-sm font-medium">{field.label}</label>
              {field.options ? (
                <select {...props}>{field.options.map((option) => <option key={option}>{option}</option>)}</select>
              ) : field.type === "textarea" ? (
                <textarea {...props} rows={3} maxLength={field.maxLength} />
              ) : (
                <input {...props} type={field.type ?? "text"} maxLength={field.maxLength}
                  step={field.type === "number" ? "any" : undefined} />
              )}
            </div>
          );
        })}
      </div>
      {children}
      {feedback && <p role={feedback.status === "error" ? "alert" : "status"} className="text-sm">{feedback.message}</p>}
      <Button type="submit" disabled={pending}><Save aria-hidden="true" />{pending ? "Salvando…" : submitLabel}</Button>
    </form>
  );
}
