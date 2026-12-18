"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { N1200_SCENARIOS, simulateN1200ProcessValue, type N1200Scenario } from "@/lib/device-bridge/novus-n1200";
import { formatDeviceMeasurement } from "../../_lib/device-workspace";

type Result = { reading: { value: number; unit: string } } | { error: string };

export function N1200Diagnostics() {
  const [scenario, setScenario] = useState<N1200Scenario>("temperature");
  const [result, setResult] = useState<Result | null>(null);

  function runSimulation() {
    try {
      setResult({ reading: simulateN1200ProcessValue(scenario) });
    } catch (error) {
      setResult({ error: error instanceof Error ? error.message : "Falha na leitura simulada." });
    }
  }

  return (
    <Card className="px-4" aria-labelledby="n1200-diagnostics">
      <div>
        <CardTitle><h2 id="n1200-diagnostics">Diagnóstico simulado</h2></CardTitle>
        <CardDescription className="mt-1">A consulta usa o endereço 1 e o registrador 0001. A unidade e a escala vêm do cenário selecionado. As leituras de teste ficam nesta tela.</CardDescription>
      </div>
      <Field className="max-w-sm gap-2">
        <FieldLabel htmlFor="n1200-scenario">Cenário da simulação</FieldLabel>
        <NativeSelect id="n1200-scenario" value={scenario} className="w-full" onChange={(event) => {
          const next = Object.keys(N1200_SCENARIOS).find((key): key is N1200Scenario => key === event.target.value);
          if (next) {
            setScenario(next);
            setResult(null);
          }
        }}>
          {Object.entries(N1200_SCENARIOS).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
        </NativeSelect>
      </Field>
      <Button type="button" onClick={runSimulation}><Play aria-hidden="true" /> Simular leitura</Button>
      {result && ("error" in result
        ? <Alert variant="destructive" role="alert"><AlertDescription>{result.error}</AlertDescription></Alert>
        : <p className="text-sm" role="status">Leitura simulada <strong>{formatDeviceMeasurement(result.reading)}</strong></p>)}
    </Card>
  );
}
