import { appendRtuCrc, readHoldingRequest, readHoldingResponse } from "./modbus-rtu";

const PV_OFFSET = 0x0001;

type Scale = { kind: "temperature"; unit: "°C" | "°F" } | { kind: "linear"; decimals: 0 | 1 | 2 | 3; unit: string };

export function createN1200ProcessQuery(address: number): Uint8Array {
  if (!Number.isInteger(address) || address < 1 || address > 247) throw new RangeError("Informe um endereço Modbus entre 1 e 247.");
  return readHoldingRequest(address, PV_OFFSET, 1);
}

export function decodeN1200ProcessValue(frame: Uint8Array, address: number, scale: Scale): { value: number; unit: string } {
  const bytes = readHoldingResponse(frame, address, 1);
  const raw = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getInt16(0);
  const decimals = scale.kind === "temperature" ? 1 : scale.decimals;
  return { value: raw / 10 ** decimals, unit: scale.unit };
}

export const N1200_SCENARIOS = {
  temperature: "Temperatura em °C",
  negative: "Temperatura negativa",
  linear: "Pressão com duas casas decimais",
  wrong_address: "Resposta de outro endereço",
  truncated: "Resposta incompleta",
  bad_crc: "CRC inválido",
  timeout: "Equipamento sem resposta",
} as const;

export type N1200Scenario = keyof typeof N1200_SCENARIOS;

export function simulateN1200ProcessValue(scenario: N1200Scenario): { value: number; unit: string } {
  if (scenario === "timeout") throw new Error("Tempo limite simulado: o N1200 não respondeu.");
  const query = createN1200ProcessQuery(1);
  const address = query[0];
  const raw = scenario === "negative" ? -75 : scenario === "linear" ? 1234 : 253;
  const frame = appendRtuCrc(Uint8Array.of(scenario === "wrong_address" ? 2 : address, query[1], 2, (raw >> 8) & 255, raw & 255));
  if (scenario === "bad_crc") frame[frame.length - 1] ^= 0xff;
  return decodeN1200ProcessValue(
    scenario === "truncated" ? frame.subarray(0, 4) : frame,
    address,
    scenario === "linear" ? { kind: "linear", decimals: 2, unit: "bar" } : { kind: "temperature", unit: "°C" },
  );
}
