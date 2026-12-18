import assert from "node:assert/strict";
import { test } from "node:test";
import groups from "../src/app/(workspace)/dispositivos/catalogo/_lib/equipment-catalog-data.json" with { type: "json" };
import { filterEquipmentCatalog } from "../src/app/(workspace)/dispositivos/catalogo/_lib/equipment-catalog.ts";

test("loads the full catalog and searches across accents and protocols", () => {
  const models = groups.flatMap((group) => group.models);
  assert.equal(groups.length, 11);
  assert.equal(models.length, 50);
  assert.equal(new Set(models.map((model) => model.name)).size, 50);
  assert.ok(models.every((model) => model.sources.length > 0));
  assert.ok(filterEquipmentCatalog(groups, "pressao novus").length === 0);
  assert.ok(filterEquipmentCatalog(groups, "pressao mensor").flatMap((group) => group.models).some(
    ({ name }) => name === "WIKA/Mensor CPG2500",
  ));
  assert.equal(filterEquipmentCatalog(groups, "vazao modbus").flatMap((group) => group.models).length, 2);
  assert.ok(filterEquipmentCatalog(groups, "pressao modbus tcp").flatMap((group) => group.models).some(
    ({ name }) => name === "Vaisala Indigo520 com BARO-1",
  ));
  assert.ok(filterEquipmentCatalog(groups, "pressao ble").flatMap((group) => group.models).some(
    ({ name }) => name === "WIKA PEW-1000",
  ));
});

test("keeps physical diagnostics separate from simulations and catalog-only models", () => {
  const models = groups.flatMap((group) => group.models);
  const diagnostics = models.filter(({ diagnostic }) => diagnostic);
  assert.equal(new Set(diagnostics.map(({ diagnostic }) => diagnostic.href)).size, 8);
  assert.deepEqual(diagnostics.filter(({ diagnostic }) => !diagnostic.simulated).map(({ name }) => name), [
    "WIKA/Mensor CPG2500",
  ]);
  assert.equal(diagnostics.filter(({ diagnostic }) => diagnostic.simulated).length, 7);
  assert.ok(models.find(({ name }) => name === "Fluke 754").sources.some(
    ({ label, url }) => label.startsWith("Driver USB oficial") && new URL(url).hostname === "www.fluke.com",
  ));
  assert.ok(models.some(({ name, diagnostic }) => name === "Presys PC-507" && !diagnostic));
});
