"use client";

import { useState, type FormEvent } from "react";
import { Play } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { FIELDLOGGER_CHANNELS, FIELDLOGGER_SCENARIOS, simulateFieldLoggerChannel, type FieldLoggerScenario } from "@/lib/device-bridge/novus-fieldlogger";
import { formatDeviceMeasurement } from "../../_lib/device-workspace";

type Result = { channel: number; value: number } | { error: string };

export function FieldLoggerDiagnostics() {
  const [result, setResult] = useState<Result | null>(null);

  function runSimulation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const channel = Number(data.get("channel"));
    const scenario = Object.keys(FIELDLOGGER_SCENARIOS).find((key): key is FieldLoggerScenario => key === data.get("scenario"));
    if (!scenario) return;
    try {
      setResult({ channel, value: simulateFieldLoggerChannel(channel, scenario) });
    } catch (error) {
      setResult({ error: error instanceof Error ? error.message : "Falha na leitura simulada." });
    }
  }

  return (
    <Card className="px-4" aria-labelledby="fieldlogger-diagnostics">
      <div>
        <CardTitle><h2 id="fieldlogger-diagnostics">Diagnóstico simulado</h2></CardTitle>
        <CardDescription className="mt-1">Nesta bancada de teste, os canais analógicos simulam temperatura em °C. No aparelho, a unidade depende da configuração do canal.</CardDescription>
      </div>
      <form onSubmit={runSimulation} onChange={() => setResult(null)} className="space-y-4">
        <div className="grid max-w-xl gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="fieldlogger-channel">Canal analógico</FieldLabel>
            <NativeSelect id="fieldlogger-channel" name="channel" className="w-full">
              {FIELDLOGGER_CHANNELS.map((channel) => <NativeSelectOption key={channel} value={channel}>Canal {channel}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="fieldlogger-scenario">Cenário da simulação</FieldLabel>
            <NativeSelect id="fieldlogger-scenario" name="scenario" className="w-full">
              {Object.entries(FIELDLOGGER_SCENARIOS).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
        </div>
        <Button type="submit"><Play aria-hidden="true" /> Simular leitura</Button>
      </form>
      {result && ("error" in result
        ? <Alert variant="destructive" role="alert"><AlertDescription>{result.error}</AlertDescription></Alert>
        : <p className="text-sm" role="status">Canal {result.channel} · Leitura simulada <strong>{formatDeviceMeasurement({ value: result.value, unit: "°C" })}</strong></p>)}
    </Card>
  );
}
