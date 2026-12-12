import type { DeviceAdapter } from "./adapter-registry";
import type { DeviceReading } from "./reading";
import { DeviceSession } from "./session";
import type { DeviceTransport } from "./transport";

export const KEYSIGHT_SCENARIOS = {
  normal: "Tensão normal",
  zero: "Tensão zero",
  negative: "Tensão negativa",
  overload: "Sobrecarga",
  invalid: "Resposta inválida",
  truncated: "Resposta incompleta",
  timeout: "Sem resposta",
} as const;

export type KeysightScenario = keyof typeof KEYSIGHT_SCENARIOS;

const responses: Record<Exclude<KeysightScenario, "timeout">, string> = {
  normal: "+1.25000000E-01\n",
  zero: "+0.00000000E+00\n",
  negative: "-1.25000000E-01\n",
  overload: "+9.90000000E+37\n",
  invalid: "+1.25000000E-01,+2.50000000E-01\n",
  truncated: "+1.25000000E-01",
};

const scalarLine = /^[ \t]*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?)[ \t]*\r?\n(?![\s\S])/;
const decoder = new TextDecoder("utf-8", { ignoreBOM: true });

export const keysight34461aAdapter: DeviceAdapter = {
  id: "keysight-34461a-dc-voltage",
  version: "1.0.0",
  protocol: "scpi",
  decode(frame) {
    const match = frame.length <= 64 ? scalarLine.exec(decoder.decode(frame)) : null;
    if (!match) return null;
    const value = Number(match[1]);
    if (!Number.isFinite(value)) return null;
    if (Math.abs(value) === 9.9e37) throw new Error("Sobrecarga indicada pelo multímetro.");
    return { id: crypto.randomUUID(), device_at: null, quality: "valid", original: { value, unit: "V" } };
  },
};

function createSimulatedTransport(scenario: KeysightScenario): DeviceTransport {
  return {
    kind: "simulated-lan",
    async open() {
      return {
        async read() {
          if (scenario === "timeout") throw new Error("Tempo limite simulado: o multímetro não respondeu.");
          // Fixtures represent READ? with the instrument configured for one DC voltage reading.
          return new TextEncoder().encode(responses[scenario]);
        },
        async close() {},
      };
    },
  };
}

export async function readKeysight34461aSimulation(scenario: KeysightScenario): Promise<DeviceReading> {
  const session = new DeviceSession({
    adapter: keysight34461aAdapter,
    transport: createSimulatedTransport(scenario),
    device: { id: "simulator-keysight-34461a", model: "34461A", manufacturer: "Keysight" },
    quantity: "Tensão elétrica",
    role: "indication",
    unit: "mV",
  });
  await session.connect();
  try {
    const reading = await session.read();
    if (!reading) throw new Error("O simulador não retornou uma leitura.");
    return reading;
  } finally {
    await session.disconnect();
  }
}
