"use client";

import { Wrench } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { recordInstrumentMaintenance, type ActionResult } from "@/app/_actions/instrument-actions";
import { Button } from "@/components/ui/button";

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
      <label htmlFor="maintenance-note" className="block text-sm font-medium">Descrição da manutenção</label>
      <textarea id="maintenance-note" name="maintenance_note" required minLength={1} maxLength={1000}
        rows={3} className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring" />
      <Button type="submit" disabled={saving}><Wrench aria-hidden="true" />{saving ? "Registrando…" : "Registrar manutenção"}</Button>
      {feedback?.message && <p role={feedback.status === "error" ? "alert" : "status"} className="text-sm">{feedback.message}</p>}
    </form>
  );
}
