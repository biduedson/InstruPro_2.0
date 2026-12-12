import type { DeviceAdapter } from "./adapter-registry";
import { appendRtuCrc, readHoldingRequest, readHoldingResponse } from "./modbus-rtu";
import type { DeviceTransport } from "./transport";

export const PROMAG_W400 = {
  address: 1,
  flowOffset: 3873, // Registers 3874–3875 in GP01045D, zero-based on the wire.
  unitOffset: 2102, // Register 2103.
} as const;

const unitFrameLength = 7;
const flowUnits = new Map([[10, "m³/h"], [16, "L/s"], [17, "L/min"]]);
const unitQuery = readHoldingRequest(PROMAG_W400.address, PROMAG_W400.unitOffset, 1);
const flowQuery = readHoldingRequest(PROMAG_W400.address, PROMAG_W400.flowOffset, 2);

export const PROMAG_SCENARIOS = {
  normal: "Vazão normal",
  zero: "Vazão zero",
  reverse: "Vazão reversa",
  bad_crc: "CRC inválido",
  exception: "Exceção Modbus",
  nan: "Valor indisponível (NaN)",
  unsupported_unit: "Unidade fora da configuração da bancada",
  timeout: "Sem resposta",
} as const;

export type PromagScenario = keyof typeof PROMAG_SCENARIOS;

export const promagW400Adapter: DeviceAdapter = {
  id: "endress-promag-w400",
  version: "1.0.0",
  protocol: "modbus-rtu",
  decode(frame) {
    // The diagnostics transport returns the unit response followed by the flow response.
    const unitData = readHoldingResponse(frame.subarray(0, unitFrameLength), PROMAG_W400.address, 1);
    const unit = flowUnits.get(new DataView(unitData.buffer).getUint16(0));
    const bytes = readHoldingResponse(frame.subarray(unitFrameLength), PROMAG_W400.address, 2);
    // Factory order 1-0-3-2: the low word comes first, with MSB first within each word.
    const ieee = Uint8Array.of(bytes[2], bytes[3], bytes[0], bytes[1]);
    const value = new DataView(ieee.buffer).getFloat32(0);
    if (!unit) throw new Error("A unidade informada pelo simulador não é suportada nesta bancada.");
    if (!Number.isFinite(value)) return null;
    return { id: crypto.randomUUID(), device_at: null, quality: "valid", original: { value, unit } };
  },
};

function simulatedResponse(request: Uint8Array, scenario: PromagScenario): Uint8Array {
  const offset = (request[2] << 8) | request[3];
  const words = (request[4] << 8) | request[5];
  if (offset === PROMAG_W400.unitOffset && words === 1) {
    return appendRtuCrc(Uint8Array.of(PROMAG_W400.address, 0x03, 2, 0, scenario === "unsupported_unit" ? 18 : 17));
  }
  if (offset !== PROMAG_W400.flowOffset || words !== 2 || scenario === "exception") {
    return appendRtuCrc(Uint8Array.of(PROMAG_W400.address, 0x83, 0x02));
  }
  if (scenario === "timeout") throw new Error("Tempo limite simulado: o Promag não respondeu à consulta.");

  const value = scenario === "zero" ? 0 : scenario === "reverse" ? -125 : scenario === "nan" ? NaN : 125;
  const ieee = new Uint8Array(4);
  new DataView(ieee.buffer).setFloat32(0, value);
  const frame = appendRtuCrc(Uint8Array.of(PROMAG_W400.address, 0x03, 4, ieee[2], ieee[3], ieee[0], ieee[1]));
  if (scenario === "bad_crc") frame[frame.length - 1] ^= 0xff;
  return frame;
}

export function createPromagW400SimulatedTransport(scenario: PromagScenario): DeviceTransport {
  return {
    kind: "simulated-rs485",
    async open() {
      return {
        async read(signal) {
          signal?.throwIfAborted();
          const unit = simulatedResponse(unitQuery, scenario);
          const flow = simulatedResponse(flowQuery, scenario);
          return Uint8Array.of(...unit, ...flow);
        },
        async close() {},
      };
    },
  };
}
