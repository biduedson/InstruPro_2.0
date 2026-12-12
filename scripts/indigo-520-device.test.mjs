import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/types/calibration") {
      return nextResolve(new URL("../src/types/calibration.ts", import.meta.url).href, context);
    }
    if (["./reading", "./normalize-measurement", "./session", "./modbus-tcp"].includes(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const { buildIndigoPressureRequest, createIndigo520SimulatedSession, indigo520Adapter } =
  await import("../src/lib/device-bridge/indigo-520.ts");
const { collectTcpResponse } = await import("../src/lib/device-bridge/modbus-tcp.ts");
const response = Uint8Array.of(0, 1, 0, 0, 0, 7, 0xf0, 3, 4, 0x50, 0, 0x44, 0x7d);

test("builds FC03 for BARO-1 and decodes the documented word order", () => {
  assert.deepEqual(buildIndigoPressureRequest(1), Uint8Array.of(0, 1, 0, 0, 0, 6, 0xf0, 3, 0, 0x2a, 0, 2));
  assert.deepEqual(indigo520Adapter.decode(response).original, { value: 1013.25, unit: "hPa" });
});

test("reassembles MBAP and register values across every two-piece split", () => {
  for (let offset = 1; offset < response.length; offset++) {
    assert.deepEqual(collectTcpResponse([response.subarray(0, offset), response.subarray(offset)], 1), response);
  }
  assert.throws(() => collectTcpResponse([response.subarray(0, -1)], 1), /incompleta/);
  assert.throws(() => collectTcpResponse([response, Uint8Array.of(0)], 1), /Comprimento MBAP divergente/);
  assert.throws(() => collectTcpResponse([new Uint8Array(261)], 1), /acima do tamanho/);
  const invalid = response.slice();
  invalid[5] = 1;
  assert.throws(() => collectTcpResponse([invalid], 1), /Comprimento MBAP inválido/);
});

test("preserves pressure in hPa, converts to kPa and does not attach readings to a calibration", async () => {
  let scenario = "normal";
  const session = createIndigo520SimulatedSession(() => scenario);
  await session.connect();
  try {
    for (scenario of ["normal", "fragmented"]) {
      const reading = await session.read();
      assert.equal(reading.protocol, "modbus-tcp");
      assert.equal(reading.transport, "simulated-tcp");
      assert.equal(reading.target, undefined);
      assert.deepEqual(reading.original, { value: 1013.25, unit: "hPa" });
      assert.deepEqual(reading.normalized, { value: 101.325, unit: "kPa" });
    }
    scenario = "unavailable";
    const unavailable = await session.read();
    assert.equal(unavailable.quality, "invalid");
    assert.equal(unavailable.normalized, null);
  } finally {
    await session.disconnect();
  }
});

test("reports wrong identifiers, lengths and Modbus exceptions", async () => {
  let scenario = "normal";
  const session = createIndigo520SimulatedSession(() => scenario);
  try {
    for (const [next, message] of [
      ["transaction", /transação divergente/], ["protocol", /protocolo inválido/],
      ["unit", /unidade divergente/], ["length", /Comprimento MBAP divergente/],
      ["incomplete", /incompleta/], ["exception", /Exceção Modbus/],
    ]) {
      scenario = next;
      await session.connect();
      await assert.rejects(() => session.read(), message);
    }
  } finally {
    await session.disconnect();
  }
});

test("clears interrupted sessions and obtains a fresh reading after reconnecting", async () => {
  let scenario = "normal";
  const session = createIndigo520SimulatedSession(() => scenario);
  await session.connect();
  try {
    for (const [next, message] of [["timeout", /Tempo limite/], ["disconnected", /Conexão simulada perdida/]]) {
      const before = session.sessionId;
      scenario = next;
      await assert.rejects(() => session.read(), message);
      assert.equal(session.sessionId, null);
      scenario = "normal";
      await session.reconnect();
      assert.notEqual(session.sessionId, before);
      assert.equal((await session.read()).quality, "valid");
    }
  } finally {
    await session.disconnect();
  }
});
