"use client";

import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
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
    <Card role="region" className="px-4" aria-labelledby="pew-diagnostics">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle><h2 id="pew-diagnostics">Diagnóstico BLE simulado</h2></CardTitle>
          <CardDescription className="mt-1">As leituras desta bancada ficam no painel de diagnóstico.</CardDescription>
        </div>
        <Badge role="status" variant="outline" className={connected ? "border-success/30 bg-success-soft text-success" : "text-muted-foreground"}>
          {busy ? "Operação em andamento" : connected ? "Conectado (simulado)" : "Desconectado"}
        </Badge>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Field className="gap-2">
          <FieldLabel htmlFor="pew-byte-order">Ordem dos bytes</FieldLabel>
          <NativeSelect id="pew-byte-order" className="w-full" value={byteOrder} disabled={busy || connected}
            onChange={(event) => {
              const next = Object.keys(PEW_BYTE_ORDERS).find((key): key is PewByteOrder => key === event.target.value);
              if (next) {
                session.current = null;
                setCanReconnect(false);
                setByteOrder(next);
                setError("");
              }
            }}>
            {Object.entries(PEW_BYTE_ORDERS).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="pew-connection-scenario">Cenário de conexão</FieldLabel>
          <NativeSelect id="pew-connection-scenario" className="w-full" value={connectionScenario} disabled={busy || connected}
            onChange={(event) => {
              const next = Object.keys(PEW_CONNECTION_SCENARIOS).find((key): key is PewConnectionScenario => key === event.target.value);
              if (next) {
                selectedConnection.current = next;
                setConnectionScenario(next);
              }
            }}>
            {Object.entries(PEW_CONNECTION_SCENARIOS).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
        <Field className="gap-2">
          <FieldLabel htmlFor="pew-reading-scenario">Cenário de leitura</FieldLabel>
          <NativeSelect id="pew-reading-scenario" className="w-full" value={readingScenario} disabled={busy}
            onChange={(event) => {
              const next = Object.keys(PEW_READING_SCENARIOS).find((key): key is PewReadingScenario => key === event.target.value);
              if (next) {
                selectedReading.current = next;
                setReadingScenario(next);
                setReading(null);
              }
            }}>
            {Object.entries(PEW_READING_SCENARIOS).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || connected} onClick={() => void run("connect")}><Plug aria-hidden="true" /> Simular conexão</Button>
        <Button type="button" variant="outline" disabled={busy || !connected} onClick={() => void run("read")}><Gauge aria-hidden="true" /> Ler pressão</Button>
        <Button type="button" variant="outline" disabled={busy || connected || !canReconnect} onClick={() => void run("reconnect")}><RefreshCw aria-hidden="true" /> Reconectar</Button>
        <Button type="button" variant="outline" disabled={busy || !connected} onClick={() => void run("disconnect")}><Unplug aria-hidden="true" /> Desconectar</Button>
      </div>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {reading && (
        <dl className="grid grid-cols-2 gap-4 text-sm" aria-live="polite">
          <div><dt className="text-muted-foreground">Leitura original</dt><dd>{formatDeviceMeasurement(reading.original)}</dd></div>
          <div><dt className="text-muted-foreground">Leitura em bar</dt><dd>{formatDeviceMeasurement(reading.normalized)}</dd></div>
        </dl>
      )}
    </Card>
  );
}
