"use client";

import { Card, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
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
    <Card role="region" className="px-4" aria-labelledby="rosemount-diagnostics">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <CardTitle><h2 id="rosemount-diagnostics">Diagnóstico HART</h2></CardTitle>
        <Badge role="status" variant="outline" className={connected ? "border-success/30 bg-success-soft text-success" : "text-muted-foreground"}>
          {busy ? "Operação em andamento" : connected ? "Conectado (simulado)" : "Desconectado"}
        </Badge>
      </div>
      <Field className="max-w-sm gap-2">
          <FieldLabel htmlFor="rosemount-scenario">Cenário de leitura</FieldLabel>
          <NativeSelect id="rosemount-scenario" value={scenario} disabled={busy}
          className="w-full"
          onChange={(event) => {
            const next = Object.keys(ROSEMOUNT_SCENARIOS).find((key): key is RosemountScenario => key === event.target.value);
            if (next) {
              selected.current = next;
              setScenario(next);
              setReading(null);
              setError("");
            }
          }}>
          {Object.entries(ROSEMOUNT_SCENARIOS).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
        </NativeSelect>
        </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || connected} onClick={() => void run("connect")}><Plug aria-hidden="true" /> Simular conexão</Button>
        <Button type="button" variant="outline" disabled={busy || !connected} onClick={() => void run("read")}><Gauge aria-hidden="true" /> Ler pressão</Button>
        <Button type="button" variant="outline" disabled={busy || status !== "disconnected"} onClick={() => void run("reconnect")}><RefreshCw aria-hidden="true" /> Reconectar</Button>
        <Button type="button" variant="outline" disabled={busy || !connected} onClick={() => void run("disconnect")}><Unplug aria-hidden="true" /> Desconectar</Button>
      </div>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {reading && (
        <dl className="grid grid-cols-2 gap-4 text-sm" aria-live="polite">
          <div><dt className="text-muted-foreground">Leitura original</dt><dd>{formatDeviceMeasurement(reading.original)}</dd></div>
          <div><dt className="text-muted-foreground">Leitura em kPa</dt><dd>{formatDeviceMeasurement(reading.normalized)}</dd></div>
        </dl>
      )}
    </Card>
  );
}
