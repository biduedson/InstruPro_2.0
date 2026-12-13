import assert from "node:assert/strict";
import { test } from "node:test";
import { getInstrumentReturnPath, instrumentDetailPath } from "../src/lib/instrument-path.ts";

const id = "3fd34b82-a67e-4c96-8153-894a446615f3";

test("instrument login return keeps the exact local instrument destination", () => {
  const localPath = instrumentDetailPath(id);
  assert.equal(localPath, "/instrumentos/" + id);
  assert.equal(getInstrumentReturnPath(localPath), localPath);
});

test("instrument login return allows only a detail route with a UUID", () => {
  for (const path of [undefined, [instrumentDetailPath(id)], "/", "/instrumentos", "/instrumentos/importar",
    instrumentDetailPath(id) + "/editar", instrumentDetailPath(id) + "?x=1", instrumentDetailPath(id) + "#section",
    "https://example.test" + instrumentDetailPath(id), "//example.test" + instrumentDetailPath(id)]) {
    assert.equal(getInstrumentReturnPath(path), null);
  }
});
