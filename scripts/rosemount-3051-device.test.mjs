import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/types/calibration") {
      return nextResolve(new URL("../src/types/calibration.ts", import.meta.url).href, context);
    }
    if (["./reading", "./normalize-measurement", "./session"].includes(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const { createRosemount3051SimulatedSession, rosemount3051Adapter } =
  await import("../src/lib/device-bridge/rosemount-3051.ts");

test("decodes HART command 1 PV in big-endian order even with a nonzero byte offset", () => {
  const frame = Uint8Array.of(0xff, 0, 0x40, 0x0c, 0x42, 0xfa, 0, 0).subarray(1);
  const sample = rosemount3051Adapter.decode(frame);
  assert.equal(sample.quality, "valid");
  assert.deepEqual(sample.original, { value: 125, unit: "kPa" });
  for (const [code, unit] of [[11, "Pa"], [237, "MPa"]]) {
    const reading = rosemount3051Adapter.decode(Uint8Array.of(0, 0, code, 0x42, 0xfa, 0, 0));
    assert.deepEqual(reading.original, { value: 125, unit });
  }
  for (const code of [14, 17]) {
    assert.throws(() => rosemount3051Adapter.decode(Uint8Array.of(0, 0, code, 0x42, 0xfa, 0, 0)), /não suportada/);
  }
  assert.throws(() => rosemount3051Adapter.decode(Uint8Array.of(...frame, 0)), /Comprimento inválido/);
});

test("preserves original and normalized pressure and reports unusable responses", async () => {
  let scenario = "bar";
  const session = createRosemount3051SimulatedSession(() => scenario);
  await session.connect();
  const sample = await session.read();
  assert.equal(sample.quality, "valid");
  assert.equal(sample.protocol, "hart");
  assert.equal(sample.transport, "simulated-hart");
  assert.equal(sample.target, undefined);
  assert.deepEqual(sample.original, { value: 1.25, unit: "bar" });
  assert.deepEqual(sample.normalized, { value: 125, unit: "kPa" });
  for (const [failure, message] of [
    ["unit", /Unidade de pressão HART/],
    ["incomplete", /Comprimento inválido/],
    ["response", /Comando HART 1 recusado/],
    ["malfunction", /Falha reportada/],
  ]) {
    scenario = failure;
    await assert.rejects(session.read(), message);
    assert.notEqual(session.sessionId, null);
  }
  scenario = "unavailable";
  assert.equal((await session.read()).quality, "invalid");
  scenario = "outOfLimits";
  assert.equal((await session.read()).quality, "out_of_range");
  await session.disconnect();
});

test("closes on a simulated timeout and restores readings on reconnect", async () => {
  let scenario = "timeout";
  const session = createRosemount3051SimulatedSession(() => scenario);
  const before = await session.connect();
  await assert.rejects(session.read(), /Tempo limite/);
  assert.equal(session.sessionId, null);
  await assert.rejects(session.read(), /Conecte o dispositivo/);
  scenario = "normal";
  assert.notEqual(await session.reconnect(), before);
  assert.deepEqual((await session.read()).normalized, { value: 125, unit: "kPa" });
  await session.disconnect();
  assert.equal(session.sessionId, null);
});
