import type { DeviceAdapter } from "./adapter-registry";
import { collectTcpResponse, readTcpHoldingData, readTcpHoldingRequest } from "./modbus-tcp";
import { DeviceSession } from "./session";

const PRESSURE = { unit: 240, address: 0x002a, words: 2 } as const;
export const INDIGO_SCENARIOS = {
  normal: "Pressão normal",
  fragmented: "Resposta em partes",
  incomplete: "Resposta incompleta",
  transaction: "Transação divergente",
  protocol: "Protocolo inválido",
  unit: "Unidade Modbus divergente",
  length: "Comprimento divergente",
  exception: "Exceção Modbus",
  unavailable: "Medição indisponível (NaN)",
  timeout: "Sem resposta",
  disconnected: "Conexão perdida",
} as const;
export type IndigoScenario = keyof typeof INDIGO_SCENARIOS;

export function buildIndigoPressureRequest(transaction: number): Uint8Array {
  return readTcpHoldingRequest(transaction, PRESSURE.unit, PRESSURE.address, PRESSURE.words);
}

export const indigo520Adapter: DeviceAdapter = {
  id: "vaisala-indigo520-baro1",
  version: "1.0.0",
  protocol: "modbus-tcp",
  decode(frame) {
    const data = readTcpHoldingData(frame, PRESSURE.unit, PRESSURE.words);
    const ieee = Uint8Array.of(data[2], data[3], data[0], data[1]);
    const value = new DataView(ieee.buffer).getFloat32(0);
    if (!Number.isFinite(value)) return null;
    return { id: crypto.randomUUID(), device_at: null, quality: "valid", original: { value, unit: "hPa" } };
  },
};

function simulatedChunks(request: Uint8Array, scenario: IndigoScenario): Uint8Array[] {
  if (scenario === "timeout") throw new Error("Tempo limite simulado sem resposta Modbus TCP.");
  if (scenario === "disconnected") throw new Error("Conexão simulada perdida. Use Reconectar.");

  const query = new DataView(request.buffer, request.byteOffset, request.byteLength);
  const supported = request[6] === 240 && request[7] === 3 && query.getUint16(8) === 0x002a && query.getUint16(10) === 2;
  const exception = scenario === "exception" || !supported;
  const payload = exception ? [0x83, 2] : [3, 4, 0x50, 0, 0x44, 0x7d];
  if (scenario === "unavailable") payload.splice(2, 4, 0, 0, 0x7f, 0xc0);
  const frame = Uint8Array.of(...request.subarray(0, 4), 0, payload.length + 1, request[6], ...payload);
  if (scenario === "transaction") frame[1] ^= 1;
  if (scenario === "protocol") frame[3] = 1;
  if (scenario === "unit") frame[6] = 241;
  if (scenario === "length") frame[5]--;
  if (scenario === "incomplete") return [frame.subarray(0, -1)];
  if (scenario === "fragmented") return [frame.subarray(0, 3), frame.subarray(3, 8), frame.subarray(8)];
  return [frame];
}

export function createIndigo520SimulatedSession(getScenario: () => IndigoScenario): DeviceSession {
  let transaction = 0;
  return new DeviceSession({
    adapter: indigo520Adapter,
    device: { id: "simulator-indigo520-baro1", model: "Indigo520 com BARO-1", manufacturer: "Vaisala" },
    quantity: "Pressão",
    role: "indication",
    unit: "kPa",
    transport: {
      kind: "simulated-tcp",
      async open() {
        return {
          async read(signal) {
            signal?.throwIfAborted();
            transaction = (transaction + 1) & 0xffff;
            const chunks = simulatedChunks(buildIndigoPressureRequest(transaction), getScenario());
            return collectTcpResponse(chunks, transaction);
          },
          async close() {},
        };
      },
    },
  });
}
