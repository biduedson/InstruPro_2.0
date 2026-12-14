"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { authorizeAuditedExport } from "@/app/_actions/audit-access-actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type Props = { target: { kind: "certificate"; certificateId: string; unitId?: string; revision?: number }
  | { kind: "report"; report: "relatorios"; format: "print" }; label: string };

export function AuditedPrintButton({ target, label }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function print() {
    setBusy(true);
    setError(false);
    try {
      const result = await authorizeAuditedExport(target);
      if (result.allowed) window.print();
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="no-print">
      <Button type="button" variant="outline" disabled={busy} onClick={() => void print()}>
        <Printer aria-hidden="true" />
        {busy ? "Preparando impressão…" : label}
      </Button>
      {error && <Alert variant="destructive" className="mt-2"><AlertDescription>Não foi possível autorizar a impressão.</AlertDescription></Alert>}
    </div>
  );
}
