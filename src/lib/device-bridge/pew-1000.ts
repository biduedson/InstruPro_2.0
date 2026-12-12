import type { DeviceAdapter } from "./adapter-registry";
import { DeviceSession } from "./session";
import type { DeviceTransport } from "./transport";

export const PEW_BYTE_ORDERS = { big: "Big-endian", little: "Little-endian" } as const;
export type PewByteOrder = keyof typeof PEW_BYTE_ORDERS;

export const PEW_CONNECTION_SCENARIOS = {
  normal: "Conexão normal",
  cancelled: "Seleção cancelada",
  missing_service: "Serviço GATT ausente",
  missing_characteristic: "Característica de pressão ausente",
  pairing_failed: "Falha de pareamento",
} as const;
export type PewConnectionScenario = keyof typeof PEW_CONNECTION_SCENARIOS;

export const PEW_READING_SCENARIOS = {
  normal: "Pressão normal",
  zero: "Pressão zero",
  negative: "Pressão negativa",
  mpa: "Unidade MPa",
  psi: "Unidade psi",
  unknown_unit: "Unidade desconhecida",
  short_frame: "Quadro incompleto",
  nan: "Valor indisponível (NaN)",
  timeout: "Sem atualização",
  disconnected: "Conexão perdida",
} as const;
export type PewReadingScenario = keyof typeof PEW_READING_SCENARIOS;

type SimulationOptions = {
  byteOrder: PewByteOrder;
  connectionScenario: () => PewConnectionScenario;
  readingScenario: () => PewReadingScenario;
};

// GATT exposes the unit and pressure separately. The simulated transport joins
// them in one local envelope for DeviceSession.
const PEW_PRESSURE_UNITS = new Map([[7, "bar"], [237, "MPa"], [6, "psi"]]);
const FIXTURES: Record<Exclude<PewReadingScenario, "timeout" | "disconnected">, { unit: number; value: number }> = {
  normal: { unit: 7, value: 1.25 },
  zero: { unit: 7, value: 0 },
  negative: { unit: 7, value: -1.25 },
  mpa: { unit: 237, value: 0.5 },
  psi: { unit: 6, value: 100 },
  unknown_unit: { unit: 255, value: 1.25 },
  short_frame: { unit: 7, value: 1.25 },
  nan: { unit: 7, value: NaN },
};

export function createPew1000Adapter(byteOrder: PewByteOrder): DeviceAdapter {
  return {
    id: "wika-pew-1000-simulation-" + byteOrder,
    version: "1.0.0",
    protocol: "ble-gatt",
    decode(frame) {
      if (frame.byteLength !== 5) return null;
      const unit = PEW_PRESSURE_UNITS.get(frame[0]);
      if (!unit) throw new Error("Unidade de pressão desconhecida na resposta simulada.");
      const value = new DataView(frame.buffer, frame.byteOffset + 1, 4).getFloat32(0, byteOrder === "little");
      if (!Number.isFinite(value)) return null;
      return { id: crypto.randomUUID(), device_at: null, quality: "valid", original: { value, unit } };
    },
  };
}

function createPew1000SimulatedTransport(options: SimulationOptions): DeviceTransport {
  return {
    kind: "simulated-ble",
    async open() {
      const connection = options.connectionScenario();
      if (connection !== "normal") throw new Error(PEW_CONNECTION_SCENARIOS[connection] + " na simulação.");
      return {
        async read(signal) {
          signal?.throwIfAborted();
          const scenario = options.readingScenario();
          if (scenario === "timeout") throw new Error("Tempo limite simulado sem atualização da pressão.");
          if (scenario === "disconnected") throw new Error("Conexão BLE simulada perdida. Use Reconectar.");
          const { unit, value } = FIXTURES[scenario];
          const frame = new Uint8Array(5);
          frame[0] = unit;
          new DataView(frame.buffer).setFloat32(1, value, options.byteOrder === "little");
          return scenario === "short_frame" ? frame.subarray(0, 4) : frame;
        },
        async close() {},
      };
    },
  };
}

export function createPew1000SimulatedSession(options: SimulationOptions): DeviceSession {
  return new DeviceSession({
    adapter: createPew1000Adapter(options.byteOrder),
    transport: createPew1000SimulatedTransport(options),
    device: { id: "simulator-pew-1000", model: "PEW-1000", manufacturer: "WIKA" },
    quantity: "Pressão",
    role: "indication",
    unit: "bar",
  });
}
