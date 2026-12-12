"use client";

import { ClipboardCheck } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { RecordFormResult } from "@/components/shared/record-form";

type Props = {
  label: string;
  action: () => Promise<RecordFormResult>;
};

export function ProcedureCommand({ action, label }: Props) {
  const [feedback, submit, pending] = useActionState(action, null);

  return (
    <form action={submit} className="space-y-2">
      <Button type="submit" variant="outline" disabled={pending}><ClipboardCheck aria-hidden="true" />{pending ? "Processando…" : label}</Button>
      {feedback && <p role={feedback.status === "error" ? "alert" : "status"} className="text-sm">{feedback.message}</p>}
    </form>
  );
}
