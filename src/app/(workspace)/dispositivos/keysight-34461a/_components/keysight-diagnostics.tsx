"use client";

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
    <section className="dashboard-panel space-y-4" aria-labelledby="keysight-diagnostics">
      <div className="dashboard-panel-head">
        <div>
          <h2 id="keysight-diagnostics">Diagnóstico SCPI</h2>
          <p>As leituras simuladas ficam nesta tela de diagnóstico.</p>
        </div>
      </div>
      <div className="max-w-sm space-y-1">
        <label className="block text-sm font-medium" htmlFor="keysight-scenario">Cenário da simulação</label>
        <select id="keysight-scenario" value={scenario} disabled={pending}
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
          onChange={(event) => {
            const next = Object.keys(KEYSIGHT_SCENARIOS).find((key): key is KeysightScenario => key === event.target.value);
            if (next) {
              setScenario(next);
              setResult({ status: "idle" });
            }
          }}>
          {Object.entries(KEYSIGHT_SCENARIOS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <Button type="button" disabled={pending} onClick={simulate}><Play aria-hidden="true" /> Simular leitura</Button>
      {pending && <p role="status" className="text-sm text-muted-foreground">Leitura em andamento…</p>}
      {result.status === "error" && <p role="alert" className="text-sm text-danger">{result.message}</p>}
      {result.status === "success" && (
        <dl className="grid grid-cols-2 gap-4 text-sm" aria-live="polite">
          <div><dt className="text-muted-foreground">Leitura original</dt><dd>{formatDeviceMeasurement(result.reading.original)}</dd></div>
          <div><dt className="text-muted-foreground">Leitura em mV</dt><dd>{formatDeviceMeasurement(result.reading.normalized)}</dd></div>
        </dl>
      )}
    </section>
  );
}
