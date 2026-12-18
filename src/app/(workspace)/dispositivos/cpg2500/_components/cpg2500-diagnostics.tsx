"use client";

import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
import { Cable, Gauge, Play, RefreshCw, Unplug } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cpg2500Adapter } from "@/lib/device-bridge/cpg2500-adapter";
import { createCpg2500SerialTransport, getCpg2500SerialAccess } from "@/lib/device-bridge/cpg2500-serial";
import { CPG2500_SIMULATED_SCENARIOS, createCpg2500SimulatedTransport, type Cpg2500Scenario } from "@/lib/device-bridge/cpg2500-simulator";
import type { DeviceReading } from "@/lib/device-bridge/reading";
import { DeviceSession } from "@/lib/device-bridge/session";
import type { DeviceTransport } from "@/lib/device-bridge/transport";
import { DeviceCalibrationReview, type DraftChoice } from "../../_components/device-calibration-review";
import { formatDeviceMeasurement } from "../../_lib/device-workspace";

type Mode = "simulated" | "serial";

export function Cpg2500Diagnostics({ drafts }: { drafts: DraftChoice[] | null }) {
  const connection = useRef<DeviceSession | null>(null);
  const operating = useRef(false);
  const scenarioRef = useRef<Cpg2500Scenario>("normal");
  const mounted = useRef(true);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode | null>(null);
  const [sample, setSample] = useState<{ reading: DeviceReading; durationMs: number } | null>(null);
  const reading = sample?.reading;
  const [scenario, setScenario] = useState<Cpg2500Scenario>("normal");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (!operating.current) void connection.current?.disconnect().catch(() => {});
    };
  }, []);

  async function run(operation: () => Promise<void>) {
    if (operating.current) return;
    operating.current = true;
    setBusy(true);
    setError(null);
    try {
      await operation();
    } catch (cause) {
      if (mounted.current) {
        const message = cause instanceof Error ? cause.message : "Falha na comunicação com a porta serial.";
        setError(message);
      }
    } finally {
      operating.current = false;
      if (mounted.current) {
        setConnected(Boolean(connection.current?.sessionId));
        setBusy(false);
      } else {
        await connection.current?.disconnect().catch(() => {});
      }
    }
  }

  async function open(transport: DeviceTransport, source: Mode) {
    await connection.current?.disconnect();
    if (!mounted.current) return;
    setMode(source);
    setSample(null);
    const session = new DeviceSession({
      adapter: cpg2500Adapter,
      transport,
      device: { id: source === "simulated" ? "simulator-cpg2500" : "wika-cpg2500", manufacturer: "WIKA/Mensor", model: "CPG2500" },
      quantity: "Pressão",
      role: "indication",
      unit: "bar",
    });
    connection.current = session;
    await session.connect();
  }

  function selectPort() {
    void run(async () => {
      const access = getCpg2500SerialAccess();
      if (!access) throw new Error("Web Serial indisponível. Use um navegador compatível em HTTPS ou localhost.");
      const port = await access.requestPort();
      if (mounted.current) await open(createCpg2500SerialTransport(port), "serial");
    });
  }

  async function read() {
    if (mounted.current) setSample(null);
    const startedAt = performance.now();
    const value = await connection.current?.read();
    if (value && mounted.current) setSample({ reading: value, durationMs: Math.round(performance.now() - startedAt) });
  }

  function simulate() {
    void run(async () => {
      if (mode !== "simulated" || !connection.current?.sessionId) {
        await open(createCpg2500SimulatedTransport({ scenario: () => scenarioRef.current }), "simulated");
      }
      if (mounted.current) await read();
    });
  }

  function reconnect() {
    void run(async () => {
      setSample(null);
      await connection.current?.reconnect();
    });
  }

  return (
    <>
    <Card role="region" className="px-4" aria-labelledby="cpg2500-diagnostics">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle><h2 id="cpg2500-diagnostics">Diagnóstico de conexão</h2></CardTitle>
          <CardDescription className="mt-1">As leituras simuladas ficam no diagnóstico. Uma leitura serial válida pode ser revisada para calibração.</CardDescription>
        </div>
        <Badge role="status" variant="outline" className={connected ? "border-success/30 bg-success-soft text-success" : "text-muted-foreground"}>
          {connected ? "Conectado" : "Desconectado"}
        </Badge>
      </div>
      <Field className="max-w-sm gap-2">
        <FieldLabel htmlFor="cpg2500-scenario">Cenário da simulação</FieldLabel>
        <NativeSelect id="cpg2500-scenario" value={scenario} disabled={busy || (mode === "serial" && connected)}
          className="w-full"
          onChange={(event) => {
            const next = Object.keys(CPG2500_SIMULATED_SCENARIOS).find((key): key is Cpg2500Scenario => key === event.target.value);
            if (next) {
              scenarioRef.current = next;
              setScenario(next);
            }
          }}>
          {Object.entries(CPG2500_SIMULATED_SCENARIOS).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
        </NativeSelect>
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || (mode === "serial" && connected)} onClick={simulate}><Play aria-hidden="true" /> Simular leitura</Button>
        <Button type="button" variant="outline" disabled={busy || connected} onClick={selectPort}><Cable aria-hidden="true" /> Selecionar porta serial</Button>
        <Button type="button" variant="outline" disabled={busy || !connected} onClick={() => run(read)}><Gauge aria-hidden="true" /> Ler pressão</Button>
        <Button type="button" variant="outline" disabled={busy || connected || mode === null} onClick={reconnect}><RefreshCw aria-hidden="true" /> Reconectar</Button>
        <Button type="button" variant="outline" disabled={busy || !connected} onClick={() => run(async () => {
          await connection.current?.disconnect();
        })}><Unplug aria-hidden="true" /> Desconectar</Button>
      </div>
      {busy && <p className="text-sm text-muted-foreground" role="status">Operação em andamento…</p>}
      {error && (
        <div className="space-y-1">
          <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
          <Button variant="link" className="px-0" render={<Link href="/calibracoes" />}>Continuar com entrada manual</Button>
        </div>
      )}
      {sample && reading && (
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
          <div><dt className="text-muted-foreground">Origem</dt><dd>{mode === "simulated" ? "Resposta simulada" : "Porta serial"}</dd></div>
          <div><dt className="text-muted-foreground">Leitura original</dt><dd>{formatDeviceMeasurement(reading.original)}</dd></div>
          <div><dt className="text-muted-foreground">Leitura em bar</dt><dd>{formatDeviceMeasurement(reading.normalized)}</dd></div>
          <div><dt className="text-muted-foreground">Tempo de resposta</dt><dd>{sample.durationMs} ms</dd></div>
          {reading.quality === "invalid" && <Alert variant="destructive" className="col-span-full"><AlertDescription>
            Resposta inválida. Confira se o formato de saída 2 e a unidade suportada estão configurados.
          </AlertDescription></Alert>}
        </dl>
      )}
    </Card>
    {mode === "serial" && reading?.quality === "valid" && <DeviceCalibrationReview key={reading.id} serial reading={reading} drafts={drafts} />}
    </>
  );
}
