import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/types/calibration") {
      return nextResolve(new URL("../src/types/calibration.ts", import.meta.url).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { deviceReadingSchema } = await import("../src/lib/device-bridge/reading.ts");

const reading = {
  id: "sample-43",
  device: { id: "pressure-01", manufacturer: "Fabricante de teste", model: "P1", serial_number: "0007" },
  session_id: "session-02",
  adapter: { id: "pressure-simulator", version: "0.1.0" },
  protocol: "simulated",
  transport: "internal",
  quantity: "Pressão",
  role: "indication",
  target: {
    execution_id: "cb92def5-1adc-407c-be9b-80dd755c72ef",
    phase: "As Left",
    cycle: "Descendente",
    reference: 1.25,
    point_index: 3,
    repetition: 2,
  },
  quality: "valid",
  original: { value: 125, unit: "kPa" },
  normalized: { value: 1.25, unit: "bar" },
  received_at: "2026-12-11T13:00:00.025Z",
  device_at: "2026-12-11T10:00:00.100-03:00",
};

test("retains the original and normalized reading, source, target and both clocks", () => {
  assert.deepEqual(deviceReadingSchema.parse(reading), reading);
  const { target, ...unassigned } = reading;
  assert.equal(deviceReadingSchema.parse({
    ...unassigned, role: "reference", device: { id: "reference-01" }, device_at: null,
  }).target, undefined);
  const { point_index, ...legacyTarget } = target;
  assert.equal(deviceReadingSchema.parse({
    ...reading, target: { ...legacyTarget, repetition: 1 },
  }).target.reference, target.reference);
});

test("supports invalid frames without inventing a normalized value", () => {
  for (const original of [null, reading.original]) {
    assert.equal(deviceReadingSchema.parse({
      ...reading, quality: "invalid", original, normalized: null,
    }).normalized, null);
  }
  assert.equal(deviceReadingSchema.safeParse({ ...reading, quality: "invalid" }).success, false);
  assert.equal(deviceReadingSchema.safeParse({ ...reading, normalized: null }).success, false);
  for (const quality of ["unstable", "delayed", "duplicate", "frozen", "out_of_range"]) {
    assert.equal(deviceReadingSchema.parse({ ...reading, quality }).quality, quality);
  }
});

test("preserves raw bytes and requires an expiration after receipt", () => {
  const bytes = Buffer.from([0, 128, 255]);
  const raw_payload = { base64: bytes.toString("base64"), expires_at: "2026-12-12T10:00:00-03:00" };
  assert.deepEqual(Buffer.from(deviceReadingSchema.parse({ ...reading, raw_payload }).raw_payload.base64, "base64"), bytes);
  assert.equal(deviceReadingSchema.safeParse({ ...reading, raw_payload: { ...raw_payload, expires_at: reading.received_at } }).success, false);
  assert.equal(deviceReadingSchema.safeParse({ ...reading, raw_payload: { base64: raw_payload.base64 } }).success, false);
  assert.equal(deviceReadingSchema.safeParse({ ...reading, raw_payload: { ...raw_payload, base64: "invalid?" } }).success, false);
});

test("rejects invalid bindings, numeric values, timestamps and decision fields", () => {
  for (const invalid of [
    { ...reading, session_id: "" },
    { ...reading, target: { ...reading.target, execution_id: "local" } },
    { ...reading, target: { ...reading.target, repetition: 0 } },
    { ...reading, target: { ...reading.target, point_index: 1.1 } },
    { ...reading, target: { ...reading.target, phase: "Other" } },
    { ...reading, original: { ...reading.original, value: Infinity } },
    { ...reading, normalized: { ...reading.normalized, unit: " " } },
    { ...reading, received_at: "2026-12-11T13:00:00" },
    { ...reading, device_at: "2026-12-11T10:00:00+29:00" },
    { ...reading, quantity: "Unknown" },
    { ...reading, role: "approval" },
    { ...reading, result: "Aprovado" },
    { ...reading, normalized: { ...reading.normalized, tolerance: 1 } },
  ]) assert.equal(deviceReadingSchema.safeParse(invalid).success, false, JSON.stringify(invalid));
});
