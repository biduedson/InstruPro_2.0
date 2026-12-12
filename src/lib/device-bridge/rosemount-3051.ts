import type { DeviceAdapter } from "./adapter-registry";
import { DeviceSession } from "./session";

const PRESSURE_UNITS = new Map([[6, "psi"], [7, "bar"], [8, "mbar"], [11, "Pa"], [12, "kPa"], [237, "MPa"]]);
const DEVICE_MALFUNCTION = 0x80;
const PV_OUT_OF_LIMITS = 0x01;

export const ROSEMOUNT_SCENARIOS = {
  normal: "Pressão em kPa",
  bar: "Pressão em bar",
  unit: "Unidade não suportada",
  incomplete: "Resposta incompleta",
  unavailable: "Medição indisponível (NaN)",
  response: "Comando recusado",
  malfunction: "Falha do transmissor",
  outOfLimits: "Pressão fora dos limites",
  timeout: "Sem resposta",
} as const;

export type RosemountScenario = keyof typeof ROSEMOUNT_SCENARIOS;

export const rosemount3051Adapter: DeviceAdapter = {
  id: "emerson-rosemount-3051-hart",
  version: "1.0.0",
  protocol: "hart",
  decode(frame) {
    // Command 1 response: response code, field device status, unit, binary32 PV.
    if (frame.length < 2) throw new Error("Resposta HART incompleta.");
    if (frame[0] !== 0) throw new Error("Comando HART 1 recusado ou com erro de comunicação.");
    if ((frame[1] & DEVICE_MALFUNCTION) !== 0) throw new Error("Falha reportada pelo transmissor HART.");
    if (frame.length !== 7) throw new Error("Comprimento inválido na resposta HART.");
    const unit = PRESSURE_UNITS.get(frame[2]);
    if (!unit) throw new Error("Unidade de pressão HART não suportada.");
    const value = new DataView(frame.buffer, frame.byteOffset, frame.byteLength).getFloat32(3);
    if (!Number.isFinite(value)) return null;
    const quality = (frame[1] & PV_OUT_OF_LIMITS) !== 0 ? "out_of_range" : "valid";
    return { id: crypto.randomUUID(), device_at: null, quality, original: { value, unit } };
  },
};

function simulateResponse(scenario: RosemountScenario): Uint8Array {
  const pressure = Uint8Array.of(0, 0, 0x0c, 0x42, 0xfa, 0, 0);
  switch (scenario) {
    case "normal": return pressure;
    case "bar": return Uint8Array.of(0, 0, 7, 0x3f, 0xa0, 0, 0);
    case "incomplete": return pressure.subarray(0, 6);
    case "response": return Uint8Array.of(64, 0);
    case "unavailable": return Uint8Array.of(0, 0, 0x0c, 0x7f, 0xc0, 0, 0);
    case "unit": pressure[2] = 0xff; return pressure;
    case "malfunction": pressure[1] = DEVICE_MALFUNCTION; return pressure;
    case "outOfLimits": pressure[1] = PV_OUT_OF_LIMITS; return pressure;
    case "timeout": throw new Error("Tempo limite simulado sem resposta HART. Use Reconectar.");
  }
}

export function createRosemount3051SimulatedSession(getScenario: () => RosemountScenario): DeviceSession {
  return new DeviceSession({
    adapter: rosemount3051Adapter,
    device: { id: "simulator-rosemount-3051", model: "Rosemount 3051", manufacturer: "Emerson" },
    quantity: "Pressão",
    role: "indication",
    unit: "kPa",
    transport: {
      kind: "simulated-hart",
      async open() {
        return {
          async read(signal) {
            signal?.throwIfAborted();
            return simulateResponse(getScenario());
          },
          async close() {},
        };
      },
    },
  });
}
