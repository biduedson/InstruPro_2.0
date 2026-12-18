import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(["./modbus-rtu", "./novus-n1200"].includes(specifier) ? specifier + ".ts" : specifier, context);
  },
});

const { createN1200ProcessQuery, decodeN1200ProcessValue, simulateN1200ProcessValue } = await import("../src/lib/device-bridge/novus-n1200.ts");
const { appendRtuCrc } = await import("../src/lib/device-bridge/modbus-rtu.ts");

test("queries only the documented process value register via FC03", () => {
  assert.deepEqual(createN1200ProcessQuery(1), Uint8Array.of(1, 3, 0, 1, 0, 1, 0xD5, 0xCA));
  for (const address of [0, 248, 1.5]) assert.throws(() => createN1200ProcessQuery(address), RangeError);
});

test("decodes signed values and uses temperature tenths or the configured process scale", () => {
  const zero = appendRtuCrc(Uint8Array.of(1, 3, 2, 0, 0));
  assert.deepEqual(decodeN1200ProcessValue(zero, 1, { kind: "temperature", unit: "°F" }), { value: 0, unit: "°F" });
  assert.deepEqual(simulateN1200ProcessValue("negative"), { value: -7.5, unit: "°C" });
  assert.deepEqual(simulateN1200ProcessValue("temperature"), { value: 25.3, unit: "°C" });
  assert.deepEqual(simulateN1200ProcessValue("linear"), { value: 12.34, unit: "bar" });
});

test("reports response length, CRC, address and timeout errors", () => {
  for (const [scenario, message] of [
    ["truncated", /incompleta/],
    ["bad_crc", /CRC inválido/],
    ["wrong_address", /outro endereço/],
    ["timeout", /Tempo limite/],
  ]) assert.throws(() => simulateN1200ProcessValue(scenario), message);
});

const { readModbusRtuSerialFrame } = await import("../src/lib/device-bridge/modbus-rtu-serial.ts");

function fakePort(chunks, { interrupted = false } = {}) {
  const events = [];
  let response;
  const readable = new ReadableStream({ start(controller) { response = controller; } });
  const writable = new WritableStream({
    write(bytes) {
      events.push(bytes);
      for (const chunk of chunks) response.enqueue(chunk);
      if (interrupted) response.close();
    },
  });
  return {
    events,
    readable,
    writable,
    async open(settings) { events.push(settings); },
    async close() {
      assert.equal(readable.locked, false);
      assert.equal(writable.locked, false);
      events.push("closed");
    },
  };
}

const settings = { baudRate: 19200, parity: "even", stopBits: 1 };
const query = createN1200ProcessQuery(2);

test("reads fragmented serial replies using the configured address and closes the port", async () => {
  const frame = appendRtuCrc(Uint8Array.of(2, 3, 2, 0, 253));
  const port = fakePort([frame.subarray(0, 1), frame.subarray(1, 4), frame.subarray(4)]);
  const received = await readModbusRtuSerialFrame(port, settings, query, 1000);
  assert.deepEqual(received, frame);
  assert.deepEqual(port.events, [
    { baudRate: 19200, parity: "even", dataBits: 8, stopBits: 1 },
    createN1200ProcessQuery(2), "closed",
  ]);
});

test("completes short Modbus exceptions and rejects wrong address and invalid CRC", async () => {
  const exception = appendRtuCrc(Uint8Array.of(2, 0x83, 2));
  const wrongAddress = appendRtuCrc(Uint8Array.of(1, 3, 2, 0, 1));
  const badCrc = Uint8Array.of(2, 3, 2, 0, 1, 0, 0);
  for (const [frame, expected] of [[exception, /Exceção Modbus/], [wrongAddress, /outro endereço/], [badCrc, /CRC inválido/]]) {
    const port = fakePort([frame]);
    const reply = await readModbusRtuSerialFrame(port, settings, query);
    assert.throws(() => decodeN1200ProcessValue(reply, 2, { kind: "temperature", unit: "°C" }), expected);
    assert.equal(port.events.at(-1), "closed");
  }
});

test("unlocks the serial streams after timeout, interruption or oversize response", async () => {
  for (const [port, expected] of [
    [fakePort([]), /não respondeu a tempo/],
    [fakePort([Uint8Array.of(2, 3)], { interrupted: true }), /interrompida/],
    [fakePort([new Uint8Array(8)]), /excedeu/],
  ]) {
    await assert.rejects(() => readModbusRtuSerialFrame(port, settings, query, 20), expected);
    assert.equal(port.events.at(-1), "closed");
  }
});

test("reuses the serial transport for a two-register FieldLogger reading", async () => {
  const { createFieldLoggerChannelQuery, decodeFieldLoggerChannelValue } = await import("../src/lib/device-bridge/novus-fieldlogger.ts");
  const request = createFieldLoggerChannelQuery(2, 8);
  const frame = appendRtuCrc(Uint8Array.of(2, 3, 4, 0xc1, 0x48, 0, 0));
  const port = fakePort([frame.subarray(0, 7), frame.subarray(7)]);
  const reply = await readModbusRtuSerialFrame(port, { ...settings, stopBits: 2 }, request);
  assert.equal(decodeFieldLoggerChannelValue(reply, 2), -12.5);
  assert.equal(port.events[0].stopBits, 2);
  assert.deepEqual(port.events[1], request);
  assert.equal(port.events.at(-1), "closed");
});

test("blocks write commands before opening the port", async () => {
  const port = fakePort([]);
  const write = appendRtuCrc(Uint8Array.of(2, 6, 0, 1, 0, 1));
  await assert.rejects(() => readModbusRtuSerialFrame(port, settings, write), /apenas consultas/);
  assert.deepEqual(port.events, []);
});
