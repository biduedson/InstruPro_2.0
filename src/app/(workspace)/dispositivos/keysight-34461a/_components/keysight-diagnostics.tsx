"use client";

import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Play } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { KEYSIGHT_SCENARIOS, readKeysight34461aSimulation, type KeysightScenario } from "@/lib/device-bridge/keysight-34461a";
import type { DeviceReading } from "@/lib/device-bridge/reading";
import { formatDeviceMeasurement } from "../../_lib/device-workspace";

type Result =
  | { status: "idle" | "pending" }
  | { status: "error"; message: string }
  | { status: "success"; reading: DeviceReading };

export function KeysightDiagnostics() {
  const [scenario, setScenario] = useState<KeysightScenario>("normal");
  const [result, setResult] = useState<Result>({ status: "idle" });
  const running = useRef(false);

  async function simulate() {
    if (running.current) return;
    running.current = true;
    setResult({ status: "pending" });
    try {
      const reading = await readKeysight34461aSimulation(scenario);
      setResult(reading.quality === "valid"
        ? { status: "success", reading }
        : { status: "error", message: "Resposta SCPI inválida. Era esperado um único valor de tensão com quebra de linha." });
    } catch (error) {
      setResult({ status: "error", message: error instanceof Error ? error.message : "Falha na leitura simulada." });
    } finally {
      running.current = false;
    }
  }

  const pending = result.status === "pending";

  return (
    <Card role="region" className="px-4" aria-labelledby="keysight-diagnostics">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle><h2 id="keysight-diagnostics">Diagnóstico SCPI</h2></CardTitle>
          <CardDescription className="mt-1">As leituras simuladas ficam nesta tela de diagnóstico.</CardDescription>
        </div>
      </div>
      <Field className="max-w-sm gap-2">
        <FieldLabel htmlFor="keysight-scenario">Cenário da simulação</FieldLabel>
        <NativeSelect id="keysight-scenario" value={scenario} disabled={pending}
          className="w-full"
          onChange={(event) => {
            const next = Object.keys(KEYSIGHT_SCENARIOS).find((key): key is KeysightScenario => key === event.target.value);
            if (next) {
              setScenario(next);
              setResult({ status: "idle" });
            }
          }}>
          {Object.entries(KEYSIGHT_SCENARIOS).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
        </NativeSelect>
      </Field>
      <Button type="button" disabled={pending} onClick={simulate}><Play aria-hidden="true" /> Simular leitura</Button>
      {pending && <p role="status" className="text-sm text-muted-foreground">Leitura em andamento…</p>}
      {result.status === "error" && <Alert variant="destructive"><AlertDescription>{result.message}</AlertDescription></Alert>}
      {result.status === "success" && (
        <dl className="grid grid-cols-2 gap-4 text-sm" aria-live="polite">
          <div><dt className="text-muted-foreground">Leitura original</dt><dd>{formatDeviceMeasurement(result.reading.original)}</dd></div>
          <div><dt className="text-muted-foreground">Leitura em mV</dt><dd>{formatDeviceMeasurement(result.reading.normalized)}</dd></div>
        </dl>
      )}
    </Card>
  );
}
