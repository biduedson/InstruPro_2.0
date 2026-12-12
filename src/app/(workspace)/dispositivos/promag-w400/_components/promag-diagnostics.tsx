"use client";

import { Play } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { createPromagW400SimulatedTransport, PROMAG_SCENARIOS, promagW400Adapter, type PromagScenario } from "@/lib/device-bridge/promag-w400";
import type { DeviceReading } from "@/lib/device-bridge/reading";
import { DeviceSession } from "@/lib/device-bridge/session";
import { formatDeviceMeasurement } from "../../_lib/device-workspace";

type Result =
  | { status: "idle" | "running" }
  | { status: "error"; message: string }
  | { status: "success"; reading: DeviceReading };

export function PromagDiagnostics() {
  const [scenario, setScenario] = useState<PromagScenario>("normal");
  const [result, setResult] = useState<Result>({ status: "idle" });
  const running = useRef(false);

  async function simulate() {
    if (running.current) return;
    running.current = true;
    setResult({ status: "running" });
    const session = new DeviceSession({
      adapter: promagW400Adapter,
      transport: createPromagW400SimulatedTransport(scenario),
      device: { id: "simulator-promag-w400", model: "Promag W 400", manufacturer: "Endress+Hauser" },
      quantity: "Vazão",
      role: "indication",
      unit: "m³/h",
    });

    try {
      await session.connect();
      const reading = await session.read();
      if (!reading || reading.quality !== "valid") {
        setResult({ status: "error", message: "Vazão indisponível na resposta simulada." });
      } else {
        setResult({ status: "success", reading });
      }
    } catch (error) {
      setResult({ status: "error", message: error instanceof Error ? error.message : "Falha na leitura simulada." });
    } finally {
      await session.disconnect();
      running.current = false;
    }
  }

  return (
    <section className="dashboard-panel space-y-4" aria-labelledby="promag-diagnostics">
      <div className="dashboard-panel-head">
        <div>
          <h2 id="promag-diagnostics">Diagnóstico Modbus RTU</h2>
          <p>As leituras simuladas ficam nesta tela de diagnóstico.</p>
        </div>
      </div>
      <div className="max-w-sm space-y-1">
        <label className="block text-sm font-medium" htmlFor="promag-scenario">Cenário da simulação</label>
        <select id="promag-scenario" value={scenario} disabled={result.status === "running"}
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
          onChange={(event) => {
            const next = Object.keys(PROMAG_SCENARIOS).find((key): key is PromagScenario => key === event.target.value);
            if (next) {
              setScenario(next);
              setResult({ status: "idle" });
            }
          }}>
          {Object.entries(PROMAG_SCENARIOS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <Button type="button" disabled={result.status === "running"} onClick={simulate}><Play aria-hidden="true" /> Simular leitura</Button>
      {result.status === "running" && <p className="text-sm text-muted-foreground" role="status">Leitura em andamento…</p>}
      {result.status === "error" && <p className="text-sm text-danger" role="alert">{result.message}</p>}
      {result.status === "success" && (
        <dl className="grid grid-cols-2 gap-4 text-sm" aria-live="polite">
          <div><dt className="text-muted-foreground">Leitura original</dt><dd>{formatDeviceMeasurement(result.reading.original)}</dd></div>
          <div><dt className="text-muted-foreground">Leitura em m³/h</dt><dd>{formatDeviceMeasurement(result.reading.normalized)}</dd></div>
        </dl>
      )}
    </section>
  );
}
