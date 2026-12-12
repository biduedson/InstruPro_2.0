import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/types/calibration") {
      return nextResolve(new URL("../src/types/calibration.ts", import.meta.url).href, context);
    }
    if (["./reading", "./normalize-measurement", "./calibration-reading-origin", "./calibration-schema"].includes(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const { DeviceAdapterRegistry } = await import("../src/lib/device-bridge/adapter-registry.ts");
const { createSimulatorTransport } = await import("../src/lib/device-bridge/simulator-transport.ts");
const { simulatorAdapter } = await import("../src/lib/device-bridge/simulator-adapter.ts");
const { DeviceSession } = await import("../src/lib/device-bridge/session.ts");
const { normalizeMeasurement } = await import("../src/lib/device-bridge/normalize-measurement.ts");
const { reviewDeviceIndication } = await import("../src/app/(workspace)/calibracoes/_lib/calibration-automatic-readings.ts");

const time = "2026-12-11T13:00:00.000Z";
const expiry = "2026-12-12T13:00:00.000Z";
const capture = {
  id: "frame-42", device_at: "2026-12-11T10:00:00-03:00", original: { value: 125, unit: "kPa" }, quality: "valid",
};
const target = {
  execution_id: "cb92def5-1adc-407c-be9b-80dd755c72ef", phase: "As Found", cycle: "Ascendente",
  reference: 1.25, point_index: 3, repetition: 2,
};
const draft = {
  executionId: target.execution_id,
  instrument: { variable: "Pressão", unit: "bar" },
  points: [{
    reference: target.reference, phase: target.phase, cycle: target.cycle,
    point_index: target.point_index, repetition: target.repetition,
    indicated: null, uncertainty: null, signal: null,
  }],
};
const encode = (data) => new TextEncoder().encode(JSON.stringify(data));

function makeSession(transport, overrides = {}) {
  const registry = new DeviceAdapterRegistry();
  registry.register(simulatorAdapter);
  return new DeviceSession({
    adapter: registry.resolve("simulator", "1.0.0"),
    transport,
    device: { id: "simulator-01" },
    quantity: "Pressão",
    role: "indication",
    unit: "bar",
    clock: () => new Date(time),
    ...overrides,
  });
}

test("resolves exact adapter versions and rejects duplicate registration", () => {
  const registry = new DeviceAdapterRegistry();
  registry.register(simulatorAdapter);
  registry.register({ ...simulatorAdapter, version: "2.0.0" });
  assert.equal(registry.resolve("simulator", "2.0.0").version, "2.0.0");
  assert.equal(registry.resolve("simulator", "1.0.0").decode(encode(capture)).id, capture.id);
  assert.throws(() => registry.register(simulatorAdapter), /já está registrada/);
  assert.throws(() => registry.resolve("simulator", "3.0.0"), /indisponível/);
});

test("normalizes supported units and rejects conversions that depend on process context", () => {
  for (const [quantity, value, from, to, expected] of [
    ["Pressão", 100, "kPa", "bar", 1],
    ["Pressão", 1, "psi", "Pa", 6894.757],
    ["Temperatura", 32, "°F", "K", 273.15],
    ["Temperatura", 373.15, "K", "°F", 212],
    ["Vazão", 100, "L/min", "m³/h", 6],
    ["Vazão", 10, "kg/h", "kg/h", 10],
    ["Nível", 1000, "mm", "m", 1],
    ["Tensão elétrica", 1, "kV", "V", 1000],
    ["Corrente elétrica", 1000, "μA", "mA", 1],
    ["Resistência elétrica", 0.002, "MΩ", "kΩ", 2],
  ]) {
    const normalized = normalizeMeasurement(quantity, { value, unit: from }, to);
    assert.ok(normalized && Math.abs(normalized.value - expected) < 1e-10, [quantity, from, to].join(" "));
    assert.equal(normalized.unit, to);
  }
  assert.equal(normalizeMeasurement("Vazão", { value: 1, unit: "kg/h" }, "L/s"), null);
  assert.equal(normalizeMeasurement("Nível", { value: 10, unit: "%" }, "m"), null);
  assert.equal(normalizeMeasurement("Pressão", { value: 1, unit: "V" }, "V"), null);
  assert.equal(normalizeMeasurement("Pressão", { value: Number.MAX_VALUE, unit: "MPa" }, "Pa"), null);
});

test("reads over a transport and forwards a normalized indication for review without changing the draft", async () => {
  const frame = encode(capture);
  let opened = 0;
  const session = makeSession({
    kind: "memory",
    async open() {
      opened++;
      const frames = [frame];
      return { read: async () => frames.shift() ?? null, close: async () => {} };
    },
  }, { retentionExpiresAt: () => new Date(expiry) });

  await assert.rejects(session.read(), /Conecte/);
  const sessionId = await session.connect();
  assert.equal(await session.connect(), sessionId);
  assert.equal(opened, 1);
  const reading = await session.read({ target });
  assert.equal(reading.session_id, sessionId);
  assert.equal(reading.transport, "memory");
  assert.equal(reading.received_at, time);
  assert.equal(reading.device_at, capture.device_at);
  assert.deepEqual(reading.original, capture.original);
  assert.deepEqual(reading.normalized, { value: 1.25, unit: "bar" });
  assert.deepEqual(Buffer.from(reading.raw_payload.base64, "base64"), Buffer.from(frame));
  assert.deepEqual(reviewDeviceIndication(reading, draft), {
    status: "success",
    matches: [{ index: 0, indicated: 1.25, origin: { source: "simulator-01", captured_at: capture.device_at } }],
  });
  assert.equal(draft.points[0].indicated, null);
  assert.equal(await session.read(), null);
  await session.disconnect();
  assert.equal(session.sessionId, null);
});

test("keeps invalid frames observable and checks role, quality and draft binding before review", async () => {
  const frames = [
    new Uint8Array([0xff]),
    encode({ ...capture, result: "Aprovado" }),
    encode({ ...capture, original: { value: 2, unit: "A" } }),
    encode({ ...capture, quality: "invalid", original: null }),
    encode({ ...capture, quality: "unstable" }),
    encode({ ...capture, device_at: null }),
  ];
  const session = makeSession({
    kind: "memory",
    open: async () => ({ read: async () => frames.shift() ?? null, close: async () => {} }),
  });

  await session.connect();
  for (const original of [null, null, { value: 2, unit: "A" }]) {
    const reading = await session.read({ target });
    assert.equal(reading.quality, "invalid");
    assert.equal(reading.normalized, null);
    assert.deepEqual(reading.original, original);
    assert.equal(reading.raw_payload, undefined);
    assert.equal(reviewDeviceIndication(reading, draft).status, "error");
  }
  const invalid = await session.read({ target });
  assert.equal(invalid.quality, "invalid");
  assert.equal(invalid.id, capture.id);
  assert.equal(invalid.device_at, capture.device_at);
  const unstable = await session.read({ target });
  assert.equal(unstable.quality, "unstable");
  assert.equal(reviewDeviceIndication(unstable, draft).status, "error");

  const reading = await session.read({ target });
  for (const input of [
    { ...reading, role: "reference" }, { ...reading, target: undefined },
    { ...reading, target: { ...target, repetition: 9 } },
    { ...reading, normalized: { ...reading.normalized, unit: "kPa" } },
  ]) assert.equal(reviewDeviceIndication(input, draft).status, "error");
  assert.equal(reviewDeviceIndication(reading, { ...draft, executionId: crypto.randomUUID() }).status, "error");
  assert.equal(reviewDeviceIndication(reading, draft).matches[0].origin.captured_at, time);

  const legacyDraft = { ...draft, points: [{ ...draft.points[0], point_index: undefined, repetition: undefined }] };
  assert.equal(reviewDeviceIndication({ ...reading, target: { ...target, point_index: undefined, repetition: 1 } }, legacyDraft).status, "success");
});

test("cleans up a lost connection before reconnecting with a new session", async () => {
  let opened = 0;
  let closed = 0;
  const session = makeSession({
    kind: "memory",
    async open() {
      const connection = ++opened;
      return {
        async read() {
          if (connection === 1) throw new Error("transporte desconectado");
          return encode(capture);
        },
        async close() {
          if (++closed === 1) throw new Error("fechamento precisa ser repetido");
        },
      };
    },
  });
  const firstSession = await session.connect();
  await assert.rejects(session.read(), (error) => (
    error instanceof AggregateError && error.errors[0].message === "transporte desconectado"
  ));
  assert.equal(session.sessionId, null);
  assert.equal(opened, 1);
  const secondSession = await session.reconnect();
  assert.notEqual(secondSession, firstSession);
  assert.equal(closed, 2);
  assert.equal((await session.read()).session_id, secondSession);
  await session.disconnect();
  assert.equal(closed, 3);
});

test("prevents concurrent operations while a transport is opening", async () => {
  const { promise, resolve } = Promise.withResolvers();
  const session = makeSession({ kind: "memory", open: () => promise });
  const connecting = session.connect();
  await assert.rejects(session.reconnect(), /operação em andamento/);
  resolve({ read: async () => null, close: async () => {} });
  assert.equal(session.sessionId, null);
  assert.equal(await connecting, session.sessionId);
  await session.disconnect();
});

test("exercises the simulator scenarios through the same session used by the workspace", async () => {
  let scenario = "normal";
  const transport = createSimulatorTransport({
    original: capture.original, scenario: () => scenario, clock: () => new Date(time),
  });
  const session = makeSession(transport, { role: "reference" });
  const firstSession = await session.connect();
  const normal = await session.read();
  assert.equal(normal.role, "reference");
  assert.equal(normal.quality, "valid");
  assert.equal(normal.device_at, time);
  assert.deepEqual(normal.normalized, { value: 1.25, unit: "bar" });

  scenario = "unstable";
  assert.equal((await session.read()).quality, "unstable");

  scenario = "delayed";
  const delayed = await session.read();
  assert.equal(delayed.quality, "delayed");
  assert.equal(Date.parse(delayed.received_at) - Date.parse(delayed.device_at), 30_000);

  scenario = "invalid";
  const invalid = await session.read();
  assert.equal(invalid.quality, "invalid");
  assert.equal(invalid.normalized, null);
  assert.equal(session.sessionId, firstSession);

  scenario = "connection_loss";
  await assert.rejects(session.read(), /Perda de conexão simulada/);
  assert.equal(session.sessionId, null);

  scenario = "normal";
  const newSession = await session.reconnect();
  assert.notEqual(newSession, firstSession);
  assert.equal((await session.read()).session_id, newSession);
  await session.disconnect();
});
