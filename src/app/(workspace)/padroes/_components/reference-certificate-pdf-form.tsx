"use client";

import { Paperclip } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { uploadReferenceCertificatePdf } from "../_actions/reference-standard-actions";
import { MAX_REFERENCE_PDF_BYTES } from "../_lib/reference-certificate-pdf";

type Props = { certificateId: string; standardId: string };

export function ReferenceCertificatePdfForm({
  certificateId,
  standardId,
}: Props) {
  const [feedback, upload, pending] = useActionState(
    uploadReferenceCertificatePdf.bind(null, standardId, certificateId),
    null,
  );
  const fieldId = `certificate-pdf-${certificateId}`;

  return (
    <form action={upload} className="space-y-2">
      <Field>
        <FieldLabel htmlFor={fieldId}>
          Anexar PDF à revisão (até 5 MB)
        </FieldLabel>
        <Input
          id={fieldId}
          name="pdf"
          type="file"
          accept="application/pdf,.pdf"
          required
          onChange={(event) => {
            const input = event.currentTarget;
            const size = input.files?.[0]?.size ?? 0;
            input.setCustomValidity(
              size > MAX_REFERENCE_PDF_BYTES
                ? "Selecione um PDF de até 5 MB."
                : "",
            );
          }}
          className="h-10 w-full max-w-md"
        />
      </Field>
      <Button type="submit" size="sm" disabled={pending}>
        <Paperclip aria-hidden="true" />
        {pending ? "Enviando…" : "Anexar PDF"}
      </Button>
      {feedback?.message && (
        <p role={feedback.status === "error" ? "alert" : "status"}>
          {feedback.message}
        </p>
      )}
    </form>
  );
}
