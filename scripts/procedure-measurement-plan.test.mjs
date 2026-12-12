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

const { countPlannedReadings, formatProcedurePoints, measurementPlanInputSchema, DEFAULT_MEASUREMENT_PLAN } = await import(
  "../src/app/(workspace)/procedimentos/_lib/measurement-plan.ts"
);

const input = {
  points: "100; 12,5; 0",
  cycles: ["Descendente"],
  phases: ["As Found", "As Left"],
  repetitions: "2",
};

test("sorts percentages, accepts decimal commas, and counts all combinations", () => {
  const plan = measurementPlanInputSchema.parse(input);
  assert.deepEqual(plan.points, [0, 12.5, 100]);
  assert.equal(formatProcedurePoints(plan.points), "0; 12,5; 100");
  assert.equal(countPlannedReadings(plan), 12);
  assert.equal(countPlannedReadings(DEFAULT_MEASUREMENT_PLAN), 10);
});

test("rejects invalid sets and readings beyond the current limit", () => {
  for (const invalid of [
    { points: "1; 1,0" }, { points: "0; 101" }, { points: "0x10" },
    { phases: [] }, { cycles: [] }, { repetitions: "2.5" }, { repetitions: "17" },
  ]) {
    assert.equal(measurementPlanInputSchema.safeParse({ ...input, ...invalid }).success, false);
  }
});
