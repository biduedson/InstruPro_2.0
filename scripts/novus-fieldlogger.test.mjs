import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier === "./modbus-rtu" ? specifier + ".ts" : specifier, context);
  },
});

const { createFieldLoggerChannelQuery, decodeFieldLoggerChannelValue, simulateFieldLoggerChannel } = await import("../src/lib/device-bridge/novus-fieldlogger.ts");
const { appendRtuCrc } = await import("../src/lib/device-bridge/modbus-rtu.ts");

test("queries only the two read-only registers for each analog channel", () => {
  for (let channel = 1; channel <= 8; channel++) {
    assert.deepEqual(
      createFieldLoggerChannelQuery(17, channel),
      appendRtuCrc(Uint8Array.of(17, 3, 0, 224 + (channel - 1) * 2, 0, 2)),
    );
  }
  for (const channel of [0, 9, 1.5]) assert.throws(() => createFieldLoggerChannelQuery(1, channel), RangeError);
  assert.throws(() => createFieldLoggerChannelQuery(0, 1), RangeError);
});

test("decodes float32 with the high word first and preserves negative values", () => {
  const frame = appendRtuCrc(Uint8Array.of(17, 3, 4, 0xc1, 0x48, 0, 0));
  assert.equal(decodeFieldLoggerChannelValue(frame, 17), -12.5);
  assert.equal(simulateFieldLoggerChannel(1, "normal"), 20.25);
  assert.equal(simulateFieldLoggerChannel(8, "negative"), -22);
});

test("rejects invalid responses and reports an unavailable simulated channel", () => {
  for (const [scenario, reason] of [
    ["wrong_address", /outro endereço/],
    ["bad_crc", /CRC inválido/],
    ["unavailable", /valor indisponível/],
    ["timeout", /Tempo limite/],
  ]) assert.throws(() => simulateFieldLoggerChannel(1, scenario), reason);

  const short = appendRtuCrc(Uint8Array.of(1, 3, 2, 0, 1));
  assert.throws(() => decodeFieldLoggerChannelValue(short, 1), /Formato/);
});
