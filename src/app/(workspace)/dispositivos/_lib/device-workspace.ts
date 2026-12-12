import { z } from "zod";
import type { DeviceReading } from "@/lib/device-bridge/reading";
import type { SimulatorScenario } from "@/lib/device-bridge/simulator-transport";

const presetIds = ["pressure", "temperature", "current"] as const;

type Sample = {
  quantity: DeviceReading["quantity"];
  original: { value: number; unit: string };
  unit: string;
};

export const SIMULATOR_PRESETS = {
  pressure: { quantity: "Pressão", original: { value: 125, unit: "kPa" }, unit: "bar" },
  temperature: { quantity: "Temperatura", original: { value: 77, unit: "°F" }, unit: "°C" },
  current: { quantity: "Corrente elétrica", original: { value: 12000, unit: "µA" }, unit: "mA" },
} satisfies Record<(typeof presetIds)[number], Sample>;

export const SCENARIO_LABELS: Record<SimulatorScenario, string> = {
  normal: "Normal",
  unstable: "Leitura instável",
  delayed: "Leitura atrasada",
  invalid: "Quadro inválido",
  connection_loss: "Perda de conexão",
};

export const QUALITY_LABELS: Record<DeviceReading["quality"], string> = {
  valid: "Válida", invalid: "Inválida", unstable: "Instável", delayed: "Atrasada",
  duplicate: "Duplicada", frozen: "Congelada", out_of_range: "Fora da faixa",
};

export const ROLE_LABELS: Record<DeviceReading["role"], string> = {
  reference: "Referência", indication: "Indicação",
};

export const simulatorInputSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome do simulador.").max(80),
  preset: z.enum(presetIds),
  role: z.enum(["reference", "indication"]),
});

const simulatorProfileSchema = simulatorInputSchema.extend({ id: z.string().min(1) });

export const deviceEventKindSchema = z.enum(["connected", "disconnected", "reconnected", "failed", "discarded"]);
const deviceEventSchema = z.object({
  id: z.uuid(),
  device: z.string().min(1),
  deviceId: z.string().min(1),
  at: z.iso.datetime({ offset: true }),
  kind: deviceEventKindSchema,
  detail: z.string(),
});

export const EVENT_LABELS: Record<z.infer<typeof deviceEventKindSchema>, string> = {
  connected: "Conexão", disconnected: "Desconexão", reconnected: "Reconexão", failed: "Falha", discarded: "Descarte",
};

const workspaceSchema = z.object({
  profiles: z.array(simulatorProfileSchema),
  events: z.array(deviceEventSchema),
});

export type SimulatorProfile = z.infer<typeof simulatorProfileSchema>;
export type DeviceEvent = z.infer<typeof deviceEventSchema>;
export type DeviceWorkspace = z.infer<typeof workspaceSchema>;

const initialWorkspace: DeviceWorkspace = {
  profiles: [{ id: "simulator-pressure", name: "Simulador de pressão", preset: "pressure", role: "indication" }],
  events: [],
};

export function parseDeviceWorkspace(raw: string): DeviceWorkspace {
  try {
    const result = workspaceSchema.safeParse(JSON.parse(raw));
    if (result.success) return result.data;
  } catch {
    // An unavailable or unreadable browser snapshot starts with the default simulator.
  }
  return initialWorkspace;
}

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "medium",
});
const number = new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: 15 });

export function formatDeviceTime(timestamp: string): string {
  return dateTime.format(new Date(timestamp));
}

export function formatDeviceMeasurement(measurement: DeviceReading["normalized"]): string {
  return measurement ? `${number.format(measurement.value)} ${measurement.unit}` : "—";
}
