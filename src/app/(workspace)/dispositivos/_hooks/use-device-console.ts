"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DeviceAdapterRegistry } from "@/lib/device-bridge/adapter-registry";
import { DeviceSession } from "@/lib/device-bridge/session";
import { simulatorAdapter } from "@/lib/device-bridge/simulator-adapter";
import { createSimulatorTransport, type SimulatorScenario } from "@/lib/device-bridge/simulator-transport";
import type { DeviceReading } from "@/lib/device-bridge/reading";
import { parseDeviceWorkspace, QUALITY_LABELS, SIMULATOR_PRESETS, type DeviceEvent, type SimulatorProfile } from "../_lib/device-workspace";
import { createDeviceWorkspaceStore } from "../_lib/device-workspace-store";

const adapters = new DeviceAdapterRegistry();
adapters.register(simulatorAdapter);

type Command = "test" | "read" | "disconnect" | "reconnect";
type Status = "disconnected" | "connected" | "failed";
type Connection = { device: SimulatorProfile; session: DeviceSession };

type Monitor = {
  deviceId: string;
  status: Status;
  reading: DeviceReading | null;
};

export function useDeviceConsole(accountId: string) {
  const [store] = useState(() => createDeviceWorkspaceStore(accountId));
  const workspace = parseDeviceWorkspace(useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot));
  const [activeId, setActiveId] = useState<string>();
  const [monitor, setMonitor] = useState<Monitor | null>(null);
  const [command, setCommand] = useState<Command | null>(null);
  const [scenario, setScenario] = useState<SimulatorScenario>("normal");
  const [error, setError] = useState<string | null>(null);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const connection = useRef<Connection | null>(null);
  const nextScenario = useRef<SimulatorScenario>("normal");
  const busy = useRef(false);
  const mounted = useRef(true);
  const selected = workspace.profiles.find((profile) => profile.id === activeId) ?? workspace.profiles[0];
  const status = monitor?.deviceId === selected?.id ? monitor?.status ?? "disconnected" : "disconnected";
  const reading = monitor?.deviceId === selected?.id ? monitor?.reading ?? null : null;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (!busy.current) void connection.current?.session.disconnect().catch(() => {});
    };
  }, []);

  function record(device: SimulatorProfile, kind: DeviceEvent["kind"], detail: string) {
    const event = {
      id: crypto.randomUUID(), at: new Date().toISOString(), device: device.name, deviceId: device.id, kind, detail,
    };
    const persisted = store.write((current) => ({ ...current, events: [event, ...current.events].slice(0, 100) }));
    if (mounted.current) setStorageAvailable(persisted);
  }

  async function releaseConnection() {
    const current = connection.current;
    if (!current) return;
    const connected = current.session.sessionId !== null;
    await current.session.disconnect();
    connection.current = null;
    if (connected) record(current.device, "disconnected", "Sessão encerrada.");
  }

  async function changeDevice(id: string | undefined, update?: () => boolean) {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setCommand("disconnect");
    try {
      await releaseConnection();
      if (!mounted.current) return;
      if (update) setStorageAvailable(update());
      setActiveId(id);
      setMonitor(null);
      setScenario("normal");
    } catch (cause) {
      if (connection.current) record(connection.current.device, "failed", "Falha ao encerrar a sessão.");
      if (mounted.current) setError(cause instanceof Error ? cause.message : "Falha ao encerrar a sessão.");
    } finally {
      busy.current = false;
      if (mounted.current) setCommand(null);
    }
  }

  async function run(next: Command) {
    if (!selected || busy.current) return;
    busy.current = true;
    nextScenario.current = scenario;
    setCommand(next);
    setError(null);
    try {
      if (next === "disconnect") {
        await releaseConnection();
        if (mounted.current) setMonitor({ deviceId: selected.id, status: "disconnected", reading });
        return;
      }

      if (connection.current?.device.id !== selected.id) {
        await releaseConnection();
        const sample = SIMULATOR_PRESETS[selected.preset];
        connection.current = {
          device: selected,
          session: new DeviceSession({
            adapter: adapters.resolve(simulatorAdapter.id, simulatorAdapter.version),
            transport: createSimulatorTransport({ original: sample.original, scenario: () => nextScenario.current }),
            device: { id: selected.id, model: "Simulador interno" },
            quantity: sample.quantity,
            role: selected.role,
            unit: sample.unit,
          }),
        };
      }
      const { session } = connection.current;
      if (next === "test" && !session.sessionId) {
        await session.connect();
        record(selected, "connected", "Sessão aberta no simulador.");
      } else if (next === "reconnect") {
        await session.reconnect();
        record(selected, "reconnected", "Nova sessão aberta no simulador.");
      }
      const sample = await session.read();
      if (sample?.quality === "invalid") record(selected, "discarded", "Quadro inválido recebido do simulador.");
      if (mounted.current) setMonitor({ deviceId: selected.id, status: "connected", reading: sample ?? reading });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Falha na comunicação com o simulador.";
      record(selected, "failed", message);
      if (mounted.current) {
        setError(message);
        setMonitor({ deviceId: selected.id, status: "failed", reading });
      }
    } finally {
      busy.current = false;
      if (mounted.current) setCommand(null);
      else await connection.current?.session.disconnect().catch(() => {});
    }
  }

  function addProfile(input: Omit<SimulatorProfile, "id">) {
    const profile = { ...input, id: crypto.randomUUID() };
    return changeDevice(profile.id, () => store.write((current) => ({
      ...current, profiles: [...current.profiles, profile],
    })));
  }

  function removeSelected() {
    if (!selected || !window.confirm(`Remover "${selected.name}" deste navegador?`)) return;
    return changeDevice(undefined, () => store.write((current) => ({
      ...current, profiles: current.profiles.filter((profile) => profile.id !== selected.id),
    })));
  }

  return {
    workspace, selected, command, status, reading, scenario, error, storageAvailable,
    setScenario, select: (id: string) => changeDevice(id), addProfile, removeSelected, run,
  };
}
