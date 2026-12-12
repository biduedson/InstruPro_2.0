import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/types/calibration") {
      return nextResolve(new URL("../src/types/calibration.ts", import.meta.url).href, context);
    }
    if (["./reading", "./normalize-measurement", "./cpg2500-adapter", "./cpg2500-serial"].includes(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const { cpg2500Adapter } = await import("../src/lib/device-bridge/cpg2500-adapter.ts");
const { createCpg2500SerialTransport } = await import("../src/lib/device-bridge/cpg2500-serial.ts");
const { createCpg2500SimulatedTransport } = await import("../src/lib/device-bridge/cpg2500-simulator.ts");
const { DeviceSession } = await import("../src/lib/device-bridge/session.ts");

const encoder = new TextEncoder();

function createSession(transport) {
  return new DeviceSession({
    adapter: cpg2500Adapter, transport,
    device: { id: "cpg2500-test", model: "CPG2500" }, quantity: "Pressão", role: "indication", unit: "bar",
  });
}

test("decodes Mensor format 2 and rejects ambiguous units, missing terminators and device errors", () => {
  for (const [frame, value, unit] of [
    [" -1.25000E+02,KPA\r\n", -125, "kPa"],
    [" +1.00000e-03, Bar\r\n", 0.001, "bar"],
    [" 0.00000E+00,PA\r\n", 0, "Pa"],
  ]) {
    const reading = cpg2500Adapter.decode(encoder.encode(frame));
    assert.deepEqual(reading.original, { value, unit });
    assert.equal(reading.device_at, null);
  }

  for (const frame of [
    " 125,KPA\r\n", " 1.25E+02\r\n", " 1.25E+02,TORR\r\n",
    " 1.25E+995,BAR\r\n", " 1.25E+02,KPA\n", " 1.25E+02,KPA\r\n\n", "E 106\r\n",
  ]) assert.equal(cpg2500Adapter.decode(encoder.encode(frame)), null);
});

function makePort(chunks) {
  const writes = [];
  const opens = [];
  let closes = 0;
  let readerCancels = 0;
  return {
    writes,
    opens,
    get closes() { return closes; },
    get readerCancels() { return readerCancels; },
    port: {
      async open(options) { opens.push(options); },
      async close() { closes++; },
      readable: new ReadableStream({
        start(controller) {
          for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        },
        cancel() { readerCancels++; },
      }),
      writable: new WritableStream({
        write(bytes) { writes.push(new TextDecoder().decode(bytes)); },
      }),
    },
  };
}

test("the serial session sends a single read-only query and assembles the measurement across chunks", async () => {
  const fake = makePort([" 1.25", "000E+02,KPA\r", "\n"]);
  const session = createSession(createCpg2500SerialTransport(fake.port));
  await session.connect();
  const sample = await session.read();
  assert.deepEqual(fake.opens, [{ baudRate: 57600, dataBits: 8, stopBits: 1, parity: "none" }]);
  assert.deepEqual(fake.writes, ["?\r"]);
  assert.deepEqual(sample.normalized, { value: 1.25, unit: "bar" });
  await session.disconnect();
  assert.equal(fake.closes, 1);
  assert.equal(fake.port.readable.locked, false);
  assert.equal(fake.port.writable.locked, false);
});

test("the serial session closes and releases both streams after a timeout or invalid framing", async () => {
  const handle = setTimeout(() => {}, 1000);
  try {
    for (const chunks of [[], [" 1.25E+02,KPA\n"], ["x".repeat(257)], [" 1.25E+02,KPA\r\nextra"]]) {
      const fake = makePort(chunks);
      const session = createSession(createCpg2500SerialTransport(fake.port, 20));
      await session.connect();
      await assert.rejects(session.read(), /tempo|inesperada|limite/);
      assert.equal(session.sessionId, null);
      assert.equal(fake.closes, 1);
      assert.equal(fake.readerCancels, 1);
      assert.equal(fake.port.readable.locked, false);
      assert.equal(fake.port.writable.locked, false);
    }
  } finally {
    clearTimeout(handle);
  }
});

test("the simulated CPG2500 uses the same adapter and normalization as the serial session", async () => {
  const session = createSession(createCpg2500SimulatedTransport());
  await session.connect();
  const sample = await session.read();
  assert.equal(sample.transport, "simulated-serial");
  assert.deepEqual(sample.original, { value: 125, unit: "kPa" });
  assert.deepEqual(sample.normalized, { value: 1.25, unit: "bar" });
  await session.disconnect();
});

test("a single simulated session exercises zero, negative pressure, delay and invalid device responses", async () => {
  let scenario = "zero";
  const session = createSession(createCpg2500SimulatedTransport({ scenario: () => scenario, delayMs: 20, timeoutMs: 250 }));
  const id = await session.connect();
  assert.deepEqual((await session.read()).normalized, { value: 0, unit: "bar" });
  scenario = "negative";
  assert.deepEqual((await session.read()).normalized, { value: -0.25, unit: "bar" });
  scenario = "slow";
  assert.deepEqual((await session.read()).normalized, { value: 1.25, unit: "bar" });
  scenario = "invalid";
  const invalid = await session.read();
  assert.equal(invalid.quality, "invalid");
  assert.equal(invalid.normalized, null);
  assert.equal(session.sessionId, id);
  await session.disconnect();
});

test("a simulated loss or timeout ends the session and late data cannot leak into a reconnection", async () => {
  let scenario = "disconnected";
  const handle = setTimeout(() => {}, 1000);
  const session = createSession(createCpg2500SimulatedTransport({
    scenario: () => scenario, delayMs: 100, timeoutMs: 30,
  }));
  try {
    const firstId = await session.connect();
    await assert.rejects(session.read(), /Perda de conexão simulada/);
    assert.equal(session.sessionId, null);

    scenario = "timeout";
    const secondId = await session.reconnect();
    assert.notEqual(secondId, firstId);
    await assert.rejects(session.read(), /não respondeu a tempo/);
    assert.equal(session.sessionId, null);

    scenario = "slow";
    const thirdId = await session.reconnect();
    await assert.rejects(session.read(), /não respondeu a tempo/);
    assert.equal(session.sessionId, null);

    scenario = "zero";
    const fourthId = await session.reconnect();
    assert.notEqual(fourthId, thirdId);
    await new Promise(resolve => setTimeout(resolve, 130));
    assert.deepEqual((await session.read()).normalized, { value: 0, unit: "bar" });
    await session.disconnect();
  } finally {
    clearTimeout(handle);
  }
});
