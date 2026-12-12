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

const { createPew1000Adapter, createPew1000SimulatedSession } = await import("../src/lib/device-bridge/pew-1000.ts");

function simulate(byteOrder = "big") {
  let reading = "normal";
  let connection = "normal";
  const session = createPew1000SimulatedSession({
    byteOrder, readingScenario: () => reading, connectionScenario: () => connection,
  });
  return {
    session,
    setReading(next) { reading = next; },
    setConnection(next) { connection = next; },
  };
}

test("uses the explicit byte order and interprets the manufacturer example as little-endian", () => {
  const big = createPew1000Adapter("big");
  const little = createPew1000Adapter("little");
  const fixture = Uint8Array.of(0xff, 7, 0x3f, 0xa0, 0, 0).subarray(1);
  assert.deepEqual(big.decode(fixture).original, { value: 1.25, unit: "bar" });
  assert.deepEqual(little.decode(Uint8Array.of(7, 0, 0, 0xa0, 0x3f)).original, { value: 1.25, unit: "bar" });
  assert.notEqual(little.decode(fixture).original.value, 1.25);
  const documented = Uint8Array.of(7, 0xa0, 0x3c, 0x2c, 0x3d);
  assert.ok(Math.abs(little.decode(documented).original.value - 0.04205) < 1e-7);
});

test("normalizes both orders and preserves original units, signs and zero", async () => {
  for (const selection of ["big", "little"]) {
    const { session, setReading } = simulate(selection);
    await session.connect();
    try {
      for (const [scenario, value, unit, bars] of [
        ["normal", 1.25, "bar", 1.25], ["zero", 0, "bar", 0], ["negative", -1.25, "bar", -1.25],
        ["mpa", 0.5, "MPa", 5], ["psi", 100, "psi", 6.894757],
      ]) {
        setReading(scenario);
        const sample = await session.read();
        assert.deepEqual(sample.original, { value, unit });
        assert.ok(Math.abs(sample.normalized.value - bars) < 1e-10);
        assert.equal(sample.normalized.unit, "bar");
        assert.equal(sample.device_at, null);
        assert.equal(sample.protocol, "ble-gatt");
        assert.equal(sample.transport, "simulated-ble");
        assert.equal(sample.target, undefined);
        assert.equal(sample.raw_payload, undefined);
      }
    } finally {
      await session.disconnect();
    }
  }
});

test("does not return a usable pressure for NaN, an incomplete sample or an unknown unit", async () => {
  const { session, setReading } = simulate();
  await session.connect();
  try {
    for (const scenario of ["nan", "short_frame"]) {
      setReading(scenario);
      const sample = await session.read();
      assert.equal(sample.quality, "invalid");
      assert.equal(sample.normalized, null);
    }
    setReading("unknown_unit");
    await assert.rejects(() => session.read(), /Unidade de pressão desconhecida/);
    setReading("normal");
    assert.equal((await session.read()).quality, "valid");
  } finally {
    await session.disconnect();
  }
});

test("reports selection, discovery and pairing failures before opening a session", async () => {
  const { session, setConnection } = simulate();
  for (const [scenario, message] of [
    ["cancelled", /Seleção cancelada/], ["missing_service", /Serviço GATT ausente/],
    ["missing_characteristic", /Característica de pressão ausente/], ["pairing_failed", /Falha de pareamento/],
  ]) {
    setConnection(scenario);
    await assert.rejects(() => session.connect(), message);
    assert.equal(session.sessionId, null);
  }
  setConnection("normal");
  await session.reconnect();
  assert.ok(session.sessionId);
  await session.disconnect();
});

test("closes the interrupted session and reads again after reconnection", async () => {
  const { session, setReading } = simulate();
  await session.connect();
  try {
    for (const [scenario, message] of [["timeout", /Tempo limite/], ["disconnected", /conexão BLE simulada perdida/i]]) {
      const previous = session.sessionId;
      setReading(scenario);
      await assert.rejects(() => session.read(), message);
      assert.equal(session.sessionId, null);
      setReading("normal");
      await session.reconnect();
      assert.notEqual(session.sessionId, previous);
      assert.deepEqual((await session.read()).normalized, { value: 1.25, unit: "bar" });
    }
  } finally {
    await session.disconnect();
  }
});
