import { appendRtuCrc, readHoldingRequest, readHoldingResponse } from "./modbus-rtu";

export const FIELDLOGGER_CHANNELS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export function createFieldLoggerChannelQuery(address: number, channel: number): Uint8Array {
  if (!Number.isInteger(address) || address < 1 || address > 247) throw new RangeError("Informe um endereço Modbus entre 1 e 247.");
  if (!Number.isInteger(channel) || channel < 1 || channel > 8) throw new RangeError("Selecione um canal analógico entre 1 e 8.");
  // The V1.7x map lists the high word first for every analog channel.
  return readHoldingRequest(address, 224 + (channel - 1) * 2, 2);
}

export function decodeFieldLoggerChannelValue(frame: Uint8Array, address: number): number {
  const bytes = readHoldingResponse(frame, address, 2);
  const value = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getFloat32(0, false);
  if (!Number.isFinite(value)) throw new Error("O canal retornou um valor indisponível.");
  return value;
}

export const FIELDLOGGER_SCENARIOS = {
  normal: "Leitura normal",
  negative: "Leitura negativa",
  unavailable: "Valor indisponível",
  wrong_address: "Resposta de outro endereço",
  bad_crc: "CRC inválido",
  timeout: "Equipamento sem resposta",
} as const;

export type FieldLoggerScenario = keyof typeof FIELDLOGGER_SCENARIOS;

export function simulateFieldLoggerChannel(channel: number, scenario: FieldLoggerScenario): number {
  const address = 1;
  const query = createFieldLoggerChannelQuery(address, channel);
  const register = (query[2] << 8) | query[3];
  const simulatedChannel = (register - 224) / 2 + 1;
  if (scenario === "timeout") throw new Error("Tempo limite simulado: o FieldLogger não respondeu.");

  const bytes = new Uint8Array(4);
  const sample = 20 + simulatedChannel / 4;
  const value = scenario === "unavailable" ? NaN : scenario === "negative" ? -sample : sample;
  new DataView(bytes.buffer).setFloat32(0, value, false);
  const frame = appendRtuCrc(Uint8Array.of(scenario === "wrong_address" ? 2 : address, query[1], bytes.length, ...bytes));
  if (scenario === "bad_crc") frame[frame.length - 1] ^= 0xff;
  return decodeFieldLoggerChannelValue(frame, address);
}
