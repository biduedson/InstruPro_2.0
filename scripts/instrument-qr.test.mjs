import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/instrument-path") {
      return nextResolve(new URL("../src/lib/instrument-path.ts", import.meta.url).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { generateInstrumentQr } = await import("../src/app/(workspace)/instrumentos/_lib/instrument-qr.ts");

test("instrument QR encodes the configured origin and the stable instrument identity", async () => {
  const id = "db82f930-e2a2-47a1-a853-376af5c14525";
  const { url, png } = await generateInstrumentQr(id, "https://calib.example.test");
  assert.equal(url.href, "https://calib.example.test/instrumentos/" + id);
  assert.match(png, /^data:image\/png;base64,/);
  const bytes = Buffer.from(png.split(",")[1], "base64");
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(bytes.readUInt32BE(16), 480);
  assert.equal(bytes.readUInt32BE(20), 480);
});
