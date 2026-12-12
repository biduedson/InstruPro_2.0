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

const { getCalibrationStatus } = await import("../src/types/calibration.ts");
const { instrumentInputSchema } = await import("../src/app/(workspace)/instrumentos/_lib/instrument-schema.ts");

const input = {
  tag: "PT-01",
  description: "Instrumento de teste",
  area: "Bancada",
  variable: "Pressão",
  range_min: 0,
  range_max: 100,
  unit: "bar",
  tolerance: 1,
  frequency_months: 12,
};

test("keeps new fields optional for existing instrument clients and allows clearing them", () => {
  const oldInput = instrumentInputSchema.parse(input);
  assert.ok(!Object.hasOwn(oldInput, "resolution"));

  const cleared = instrumentInputSchema.parse({
    ...input, resolution: null, criticality: null, responsible: null, operational_status: null,
  });
  assert.equal(cleared.resolution, null);
  assert.equal(cleared.criticality, null);
  assert.equal(cleared.responsible, null);
  assert.equal(cleared.operational_status, null);
});

test("validates new instrument fields without conflating calibration and operational states", () => {
  const registered = instrumentInputSchema.parse({
    ...input, resolution: 0.01, criticality: "Alta", responsible: " Operação ", operational_status: "Bloqueado",
  });
  assert.equal(registered.responsible, "Operação");
  assert.equal(registered.operational_status, "Bloqueado");
  assert.equal(getCalibrationStatus({
    ...registered, last_result: "Aprovado", next_calibration: "2027-03-01",
  }, "2026-12-10"), "Em dia");

  for (const field of [
    { resolution: 0 }, { resolution: -0.01 }, { resolution: Number.POSITIVE_INFINITY },
    { criticality: "Urgente" }, { responsible: " " }, { operational_status: "Em dia" },
  ]) {
    assert.equal(instrumentInputSchema.safeParse({ ...input, ...field }).success, false);
  }
});
