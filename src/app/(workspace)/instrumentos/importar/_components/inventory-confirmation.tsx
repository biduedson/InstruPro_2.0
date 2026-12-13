"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { Check } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { confirmInventory } from "../_actions/confirm-inventory";
import type { PreviewRow } from "../_lib/inventory-preview";
import { InventoryReceipt } from "./inventory-receipt";

type Props = { rows: PreviewRow[]; onPendingChange: (pending: boolean) => void };

export function InventoryConfirmation({ rows, onPendingChange }: Props) {
  const batch = useRef<string | null>(null);
  const running = useRef(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof confirmInventory>> | null>(null);
  const [transportError, setTransportError] = useState(false);
  const eligible = rows.filter((row) => row.status === "valid").length;

  async function submit() {
    if (running.current || result?.status === "success" || eligible === 0) return;
    running.current = true;
    setPending(true);
    onPendingChange(true);
    setTransportError(false);
    try {
      batch.current ??= crypto.randomUUID();
      setResult(await confirmInventory({
        id: batch.current,
        rows: rows.map((row) => ({
          line: row.line,
          tag: row.tag,
          instrument: row.status === "valid" ? row.instrument : null,
        })),
      }));
    } catch {
      setTransportError(true);
    } finally {
      running.current = false;
      setPending(false);
      onPendingChange(false);
    }
  }

  if (result?.status === "success") return <InventoryReceipt id={result.id} outcomes={result.outcomes} />;
  if (!eligible) return null;

  return (
    <Card aria-labelledby="confirm-inventory-label">
      <CardHeader><CardTitle><h2 id="confirm-inventory-label" className="font-semibold">Confirmar importação</h2></CardTitle>
      <CardDescription>
        Ao confirmar, as linhas válidas na prévia serão revalidadas para cadastro. As linhas com pendências ficam no comprovante.
      </CardDescription></CardHeader>
      <CardContent className="space-y-3">
      <Button type="button" disabled={pending} onClick={() => void submit()}>
        <Check aria-hidden="true" />
        {pending ? "Confirmando lote…" : "Confirmar lote (" + eligible + ")"}
      </Button>
      {transportError
        ? <p role="alert" className="text-sm text-danger">Falha de comunicação. Clique em Confirmar lote novamente para recuperar o resultado.</p>
        : result?.status === "error" && <p role="alert" className="text-sm text-danger">{result.message}</p>}
      </CardContent>
    </Card>
  );
}
