"use client";

import { Gauge, Plug, RefreshCw, Unplug } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { createRosemount3051SimulatedSession, ROSEMOUNT_SCENARIOS, type RosemountScenario } from "@/lib/device-bridge/rosemount-3051";
import type { DeviceReading } from "@/lib/device-bridge/reading";
import type { DeviceSession } from "@/lib/device-bridge/session";
import { formatDeviceMeasurement } from "../../_lib/device-workspace";

export function Rosemount3051Diagnostics() {
  const selected = useRef<RosemountScenario>("normal");
  const connection = useRef<DeviceSession | null>(null);
  const running = useRef(false);
  const [scenario, setScenario] = useState<RosemountScenario>("normal");
  const [status, setStatus] = useState<"idle" | "connected" | "disconnected">("idle");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<DeviceReading | null>(null);
  const [error, setError] = useState("");
  const connected = status === "connected";

  async function run(action: "connect" | "reconnect" | "read" | "disconnect") {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setReading(null);
    setError("");
    const session = connection.current ?? createRosemount3051SimulatedSession(() => selected.current);
    connection.current = session;
    try {
      switch (action) {
        case "connect": await session.connect(); break;
        case "reconnect": await session.reconnect(); break;
        case "disconnect": await session.disconnect(); break;
        case "read": {
          const sample = await session.read();
          if (sample?.quality === "valid") setReading(sample);
          else if (sample?.quality === "out_of_range") setError("Pressão fora dos limites reportados pelo transmissor.");
          else setError("Pressão indisponível na resposta simulada.");
          break;
        }
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Falha na bancada simulada.");
    } finally {
      setStatus(session.sessionId === null ? "disconnected" : "connected");
      setBusy(false);
      running.current = false;
    }
  }

  return (
    <section className="dashboard-panel space-y-4" aria-labelledby="rosemount-diagnostics">
      <div className="dashboard-panel-head">
        <h2 id="rosemount-diagnostics">Diagnóstico HART</h2>
        <span role="status" className={"dashboard-status " + (connected ? "dashboard-status-success" : "dashboard-status-neutral")}>
          {busy ? "Operação em andamento" : connected ? "Conectado (simulado)" : "Desconectado"}
        </span>
      </div>
      <label className="block max-w-sm space-y-1 text-sm font-medium">
        <span>Cenário de leitura</span>
        <select id="rosemount-scenario" value={scenario} disabled={busy}
          className="block w-full rounded-md border border-border bg-background px-3 py-2 focus-visible:ring-2 focus-visible:ring-ring"
          onChange={(event) => {
            const next = Object.keys(ROSEMOUNT_SCENARIOS).find((key): key is RosemountScenario => key === event.target.value);
            if (next) {
              selected.current = next;
              setScenario(next);
              setReading(null);
              setError("");
            }
          }}>
          {Object.entries(ROSEMOUNT_SCENARIOS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || connected} onClick={() => void run("connect")}><Plug aria-hidden="true" /> Simular conexão</Button>
        <Button type="button" variant="outline" disabled={busy || !connected} onClick={() => void run("read")}><Gauge aria-hidden="true" /> Ler pressão</Button>
        <Button type="button" variant="outline" disabled={busy || status !== "disconnected"} onClick={() => void run("reconnect")}><RefreshCw aria-hidden="true" /> Reconectar</Button>
        <Button type="button" variant="outline" disabled={busy || !connected} onClick={() => void run("disconnect")}><Unplug aria-hidden="true" /> Desconectar</Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {reading && (
        <dl className="grid grid-cols-2 gap-4 text-sm" aria-live="polite">
          <div><dt className="text-muted-foreground">Leitura original</dt><dd>{formatDeviceMeasurement(reading.original)}</dd></div>
          <div><dt className="text-muted-foreground">Leitura em kPa</dt><dd>{formatDeviceMeasurement(reading.normalized)}</dd></div>
        </dl>
      )}
    </section>
  );
}
