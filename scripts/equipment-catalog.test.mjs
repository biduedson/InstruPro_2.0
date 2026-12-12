import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { filterEquipmentCatalog, parseEquipmentCatalog } from "../src/app/(workspace)/dispositivos/catalogo/_lib/equipment-catalog.ts";

test("renders the full catalog from the documented source and searches across accents and protocols", () => {
  const markdown = readFileSync(new URL("../CATALOGO_DE_EQUIPAMENTOS_DEVICE_BRIDGE.md", import.meta.url), "utf8");
  const groups = parseEquipmentCatalog(markdown);
  const models = groups.flatMap((group) => group.models);
  assert.equal(groups.length, 10);
  assert.equal(models.length, 35);
  assert.equal(new Set(models.map((model) => model.name)).size, 35);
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
