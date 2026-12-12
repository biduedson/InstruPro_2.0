import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/types/calibration") {
      return nextResolve(new URL("../src/types/calibration.ts", import.meta.url).href, context);
    }
    if (["./reading", "./normalize-measurement", "./modbus-rtu"].includes(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const { appendRtuCrc, readHoldingRequest, readHoldingResponse } = await import("../src/lib/device-bridge/modbus-rtu.ts");
const { PROMAG_W400, createPromagW400SimulatedTransport, promagW400Adapter } = await import("../src/lib/device-bridge/promag-w400.ts");
const { DeviceSession } = await import("../src/lib/device-bridge/session.ts");

function frame(hex) {
  return Uint8Array.from(hex.split(" "), (byte) => Number.parseInt(byte, 16));
}

async function sample(scenario) {
  const session = new DeviceSession({
    adapter: promagW400Adapter,
    transport: createPromagW400SimulatedTransport(scenario),
    device: { id: "promag-test", model: "Promag W 400" },
    quantity: "Vazão",
    role: "indication",
    unit: "m³/h",
  });
  await session.connect();
  try {
    return await session.read();
  } finally {
    await session.disconnect();
    assert.equal(session.sessionId, null);
  }
}

test("builds read-only FC03 requests with the documented zero-based offsets and CRC", () => {
  const { address, unitOffset, flowOffset } = PROMAG_W400;
  assert.deepEqual(readHoldingRequest(1, 0, 10), frame("01 03 00 00 00 0a c5 cd"));
  assert.deepEqual(readHoldingRequest(address, unitOffset, 1), frame("01 03 08 36 00 01 66 64"));
  assert.deepEqual(readHoldingRequest(address, flowOffset, 2), frame("01 03 0f 21 00 02 97 15"));
});

test("decodes the unit and a fixed signed IEEE 754 fixture in the factory word order", () => {
  const reading = promagW400Adapter.decode(frame("01 03 02 00 11 78 48 01 03 04 00 00 42 fa 4a d0"));
  assert.deepEqual(reading.original, { value: 125, unit: "L/min" });
  assert.equal(reading.device_at, null);
});

test("rejects a different slave address, function and incorrect response length", () => {
  assert.throws(() => readHoldingResponse(frame("01 03 00"), 1, 1), /incompleta/);
  for (const [payload, message] of [
    ["02 03 02 00 11", /outro endereço/],
    ["01 04 02 00 11", /Formato/],
    ["01 03 04 00 11", /Formato/],
    ["01 03 02 00 11 00", /Formato/],
  ]) assert.throws(() => readHoldingResponse(appendRtuCrc(frame(payload)), 1, 1), message);
});

test("normalizes normal, zero and reverse volumetric flow without a calibration target", async () => {
  for (const [scenario, original, normalized] of [
    ["normal", 125, 7.5],
    ["zero", 0, 0],
    ["reverse", -125, -7.5],
  ]) {
    const reading = await sample(scenario);
    assert.deepEqual(reading.original, { value: original, unit: "L/min" });
    assert.deepEqual(reading.normalized, { value: normalized, unit: "m³/h" });
    assert.equal(reading.quality, "valid");
    assert.equal(reading.transport, "simulated-rs485");
    assert.equal(reading.target, undefined);
    assert.equal(reading.raw_payload, undefined);
  }
});

test("marks NaN as invalid without presenting it as zero", async () => {
  const reading = await sample("nan");
  assert.equal(reading.quality, "invalid");
  assert.equal(reading.original, null);
  assert.equal(reading.normalized, null);
});

test("reports invalid CRC, a Modbus exception, unsupported unit and timeout", async () => {
  for (const [scenario, message] of [
    ["bad_crc", /CRC inválido/],
    ["exception", /Exceção Modbus \(código 2\)/],
    ["unsupported_unit", /unidade .* não é suportada/],
    ["timeout", /Tempo limite simulado/],
  ]) await assert.rejects(() => sample(scenario), message);

  assert.equal((await sample("normal")).quality, "valid");
});
