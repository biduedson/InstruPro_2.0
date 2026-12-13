"use client";

import { Wrench } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { recordInstrumentMaintenance, type ActionResult } from "@/app/_actions/instrument-actions";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

type Props = { instrumentId: string };

export function MaintenanceForm({ instrumentId }: Props) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget;
    setFeedback(null);
    setSaving(true);
    try {
      const result = await recordInstrumentMaintenance({
        instrumentId, note: new FormData(form).get("maintenance_note"),
      });
      setFeedback(result);
      if (result.status === "success") {
        form.reset();
        router.refresh();
      }
    } catch {
      setFeedback({ status: "error", message: "Não foi possível registrar a manutenção." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <Field>
        <FieldLabel htmlFor="maintenance-note">Descrição da manutenção</FieldLabel>
        <Textarea id="maintenance-note" name="maintenance_note" required minLength={1} maxLength={1000} rows={3} />
      </Field>
      <Button type="submit" disabled={saving}><Wrench aria-hidden="true" />{saving ? "Registrando…" : "Registrar manutenção"}</Button>
      {feedback?.message && <p role={feedback.status === "error" ? "alert" : "status"} className="text-sm">{feedback.message}</p>}
    </form>
  );
}
