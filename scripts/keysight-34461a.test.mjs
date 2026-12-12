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

const { keysight34461aAdapter, readKeysight34461aSimulation } = await import("../src/lib/device-bridge/keysight-34461a.ts");
const encoder = new TextEncoder();
const parse = (value) => keysight34461aAdapter.decode(encoder.encode(value));

test("decodes one SCPI voltage with an exact line terminator", () => {
  for (const [frame, value] of [
    ["+1.25000000E-01\n", 0.125],
    ["-1.25000000e-01\r\n", -0.125],
    [" 0\n", 0],
  ]) {
    const reading = parse(frame);
    assert.deepEqual(reading.original, { value, unit: "V" });
    assert.equal(reading.device_at, null);
  }
});

test("rejects incomplete, oversized, nonnumeric and multi-value frames", () => {
  for (const frame of [
    "", "1.25", "1.25\n\n", "1.25\n2.5\n", "1.25,2.5\n", "NaN\n", "0xff\n", "1.25 V\n",
    "1E+999\n", "1.25\r", "1.25\n\u2028", "\uFEFF1.25\n", " ".repeat(64) + "1\n",
  ]) assert.equal(parse(frame), null, JSON.stringify(frame));
});

test("reports the overload sentinel for both signs instead of treating it as voltage", () => {
  for (const frame of ["+9.90000000E+37\n", "-9.9e37\n"]) {
    assert.throws(() => parse(frame), /Sobrecarga/);
  }
});

test("normalizes simulated voltage to mV without assigning a calibration target", async () => {
  for (const [scenario, volts, millivolts] of [["normal", 0.125, 125], ["zero", 0, 0], ["negative", -0.125, -125]]) {
    const reading = await readKeysight34461aSimulation(scenario);
    assert.deepEqual(reading.original, { value: volts, unit: "V" });
    assert.deepEqual(reading.normalized, { value: millivolts, unit: "mV" });
    assert.equal(reading.protocol, "scpi");
    assert.equal(reading.transport, "simulated-lan");
    assert.equal(reading.target, undefined);
    assert.equal(reading.raw_payload, undefined);
  }
});

test("drops invalid measurements and captures a new valid reading after overload or timeout", async () => {
  const before = await readKeysight34461aSimulation("normal");
  for (const scenario of ["invalid", "truncated"]) {
    const reading = await readKeysight34461aSimulation(scenario);
    assert.equal(reading.quality, "invalid");
    assert.equal(reading.normalized, null);
  }
  await assert.rejects(() => readKeysight34461aSimulation("overload"), /Sobrecarga/);
  await assert.rejects(() => readKeysight34461aSimulation("timeout"), /Tempo limite simulado/);
  const after = await readKeysight34461aSimulation("normal");
  assert.notEqual(after.session_id, before.session_id);
  assert.deepEqual(after.normalized, before.normalized);
});
