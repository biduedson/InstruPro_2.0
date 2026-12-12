"use client";

import { Gauge, Plug, RefreshCw, Unplug } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  createPew1000SimulatedSession, PEW_BYTE_ORDERS, PEW_CONNECTION_SCENARIOS, PEW_READING_SCENARIOS,
  type PewByteOrder, type PewConnectionScenario, type PewReadingScenario,
} from "@/lib/device-bridge/pew-1000";
import type { DeviceReading } from "@/lib/device-bridge/reading";
import type { DeviceSession } from "@/lib/device-bridge/session";
import { formatDeviceMeasurement } from "../../_lib/device-workspace";

const SELECT_CLASS = "block w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring";

export function Pew1000Diagnostics() {
  const session = useRef<DeviceSession | null>(null);
  const running = useRef(false);
  const selectedConnection = useRef<PewConnectionScenario>("normal");
  const selectedReading = useRef<PewReadingScenario>("normal");
  const [byteOrder, setByteOrder] = useState<PewByteOrder>("big");
  const [connectionScenario, setConnectionScenario] = useState<PewConnectionScenario>("normal");
  const [readingScenario, setReadingScenario] = useState<PewReadingScenario>("normal");
  const [canReconnect, setCanReconnect] = useState(false);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<DeviceReading | null>(null);
  const [error, setError] = useState("");

  async function run(action: "connect" | "reconnect" | "read" | "disconnect") {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setReading(null);
    setError("");

    const current = session.current ?? createPew1000SimulatedSession({
      byteOrder,
      connectionScenario: () => selectedConnection.current,
      readingScenario: () => selectedReading.current,
    });
    session.current = current;
    setCanReconnect(true);
    try {
      if (action === "connect") await current.connect();
      if (action === "reconnect") await current.reconnect();
      if (action === "disconnect") await current.disconnect();
      if (action === "read") {
        const sample = await current.read();
        if (sample?.quality === "valid") setReading(sample);
        else setError("Leitura de pressão inválida. Confira o formato e o valor do quadro simulado.");
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Falha na bancada simulada.");
    } finally {
      setConnected(current.sessionId !== null);
      setBusy(false);
      running.current = false;
    }
  }

  return (
    <section className="dashboard-panel space-y-4" aria-labelledby="pew-diagnostics">
      <div className="dashboard-panel-head">
        <div>
          <h2 id="pew-diagnostics">Diagnóstico BLE simulado</h2>
          <p>As leituras desta bancada ficam no painel de diagnóstico.</p>
        </div>
        <span role="status" className={"dashboard-status " + (connected ? "dashboard-status-success" : "dashboard-status-neutral")}>
          {busy ? "Operação em andamento" : connected ? "Conectado (simulado)" : "Desconectado"}
        </span>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="space-y-1 text-sm font-medium">
          <span>Ordem dos bytes</span>
          <select id="pew-byte-order" className={SELECT_CLASS} value={byteOrder} disabled={busy || connected}
            onChange={(event) => {
              const next = Object.keys(PEW_BYTE_ORDERS).find((key): key is PewByteOrder => key === event.target.value);
              if (next) {
                session.current = null;
                setCanReconnect(false);
                setByteOrder(next);
                setError("");
              }
            }}>
            {Object.entries(PEW_BYTE_ORDERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>Cenário de conexão</span>
          <select id="pew-connection-scenario" className={SELECT_CLASS} value={connectionScenario} disabled={busy || connected}
            onChange={(event) => {
              const next = Object.keys(PEW_CONNECTION_SCENARIOS).find((key): key is PewConnectionScenario => key === event.target.value);
              if (next) {
                selectedConnection.current = next;
                setConnectionScenario(next);
              }
            }}>
            {Object.entries(PEW_CONNECTION_SCENARIOS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>Cenário de leitura</span>
          <select id="pew-reading-scenario" className={SELECT_CLASS} value={readingScenario} disabled={busy}
            onChange={(event) => {
              const next = Object.keys(PEW_READING_SCENARIOS).find((key): key is PewReadingScenario => key === event.target.value);
              if (next) {
                selectedReading.current = next;
                setReadingScenario(next);
                setReading(null);
              }
            }}>
            {Object.entries(PEW_READING_SCENARIOS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || connected} onClick={() => void run("connect")}><Plug aria-hidden="true" /> Simular conexão</Button>
        <Button type="button" variant="outline" disabled={busy || !connected} onClick={() => void run("read")}><Gauge aria-hidden="true" /> Ler pressão</Button>
        <Button type="button" variant="outline" disabled={busy || connected || !canReconnect} onClick={() => void run("reconnect")}><RefreshCw aria-hidden="true" /> Reconectar</Button>
        <Button type="button" variant="outline" disabled={busy || !connected} onClick={() => void run("disconnect")}><Unplug aria-hidden="true" /> Desconectar</Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {reading && (
        <dl className="grid grid-cols-2 gap-4 text-sm" aria-live="polite">
          <div><dt className="text-muted-foreground">Leitura original</dt><dd>{formatDeviceMeasurement(reading.original)}</dd></div>
          <div><dt className="text-muted-foreground">Leitura em bar</dt><dd>{formatDeviceMeasurement(reading.normalized)}</dd></div>
        </dl>
      )}
    </section>
  );
}
