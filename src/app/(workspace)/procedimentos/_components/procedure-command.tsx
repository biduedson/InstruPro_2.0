"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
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
      <Button type="submit" variant="outline" disabled={pending}>
        <ClipboardCheck aria-hidden="true" />
        {pending ? "Processando…" : label}
      </Button>
      {feedback && (
        <Alert
          role={feedback.status === "error" ? "alert" : "status"}
          variant={feedback.status === "error" ? "destructive" : "default"}
        >
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      )}
    </form>
  );
}
