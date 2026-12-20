import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/types/calibration") {
      return nextResolve(new URL("../src/types/calibration.ts", import.meta.url).href, context);
    }
    if (["./calibration-reading-origin", "./calibration-schema", "../../calibracoes/_lib/calibration-reading-origin", "./certificate-data"].includes(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const { createCalibrationPoints, createProcedureCalibrationPoints, evaluateCalibrationPreview } = await import(
  "../src/app/(workspace)/calibracoes/_lib/calibration-schema.ts"
);

const { reviewAutomaticReadings } = await import("../src/app/(workspace)/calibracoes/_lib/calibration-automatic-readings.ts");
const { getMeasurementRows, getHysteresis } = await import("../src/app/(workspace)/certificados/_lib/certificate-measurements.ts");

test("uses the guarded threshold and considers As Left", () => {
  const instrument = { range_min: 0, range_max: 100, tolerance: 1 };
  const points = (phase, error) => createCalibrationPoints(instrument, phase).map((point) => ({
    ...point,
    indicated: point.reference + error,
    uncertainty: 0.5,
  }));
  const rejected = points("As Found", 1);
  assert.deepEqual(evaluateCalibrationPreview(rejected, instrument), {
    result: "Reprovado",
    maxError: 1.5,
  });
  assert.deepEqual(evaluateCalibrationPreview([...rejected, ...points("As Left", 0.5)], instrument), {
    result: "Aprovado",
    maxError: 1,
  });
  assert.equal(evaluateCalibrationPreview(points("As Found", 0).slice(1), instrument), null);
});

test("matches the SQL operation order at a floating-point decision boundary", () => {
  const instrument = { range_min: 0, range_max: 1, tolerance: 30 };
  const points = createCalibrationPoints(instrument, "As Found").map((point) => ({
    ...point,
    indicated: point.reference === 0 ? 0.1 : point.reference,
    uncertainty: 0.2,
  }));
  assert.deepEqual(evaluateCalibrationPreview(points, instrument), {
    result: "Aprovado",
    maxError: 30,
  });
});

test("executes the published grid with fractional setpoints and independent repetitions", () => {
  const instrument = { range_min: -2, range_max: 6, tolerance: 1 };
  const plan = { points: [0, 12.5, 100], cycles: ["Descendente"], repetitions: 2, phases: ["As Left"] };
  const readings = createProcedureCalibrationPoints(instrument, plan).map((point) => ({
    ...point, indicated: point.reference, uncertainty: 0.04,
  }));
  assert.deepEqual(readings.map((point) => [point.reference, point.repetition]), [
    [-2, 1], [-2, 2], [-1, 1], [-1, 2], [6, 1], [6, 2],
  ]);
  assert.deepEqual(evaluateCalibrationPreview(readings, instrument, plan), { result: "Aprovado", maxError: 0.5 });
  assert.equal(evaluateCalibrationPreview(readings.slice(1), instrument, plan), null);
  assert.equal(evaluateCalibrationPreview([readings[1], ...readings.slice(1)], instrument, plan), null);
  assert.equal(evaluateCalibrationPreview([{ ...readings[0], reference: 0 }, ...readings.slice(1)], instrument, plan), null);
});

test("pairs certificate measurements by phase and repetition without averaging", () => {
  const ascending = { phase: "As Left", cycle: "Ascendente", reference: 50, indicated: 51, repetition: 1 };
  const descending = { ...ascending, cycle: "Descendente", indicated: 53 };
  const unpaired = { ...descending, repetition: 2, indicated: 52 };
  const points = [ascending, descending, unpaired, { ...ascending, phase: "As Found" }];
  const rows = getMeasurementRows({ points }, "As Left");
  assert.deepEqual(rows, [
    { reference: 50, repetition: 1, ascending, descending },
    { reference: 50, repetition: 2, descending: unpaired },
  ]);
  assert.equal(getHysteresis(rows[0], 100), 2);
  assert.equal(getHysteresis(rows[1], 100), null);
});
test("matches captured indications to exact draft readings and rejects ambiguous batches", () => {
  const instrument = { range_min: 0, range_max: 100 };
  const plan = { points: [20], cycles: ["Ascendente"], repetitions: 2, phases: ["As Found"] };
  const points = createProcedureCalibrationPoints(instrument, plan);
  const reading = {
    phase: "As Found", cycle: "Ascendente", reference: 20, point_index: 1, repetition: 2,
    indicated: 20.1, captured_at: "2026-12-11T12:00:00-03:00",
  };
  const batch = (readings, unit = "bar") => JSON.stringify({ readings, unit, source: "Leitor de teste" });
  assert.deepEqual(reviewAutomaticReadings(batch([reading]), points, "bar"), {
    status: "success",
    matches: [{ index: 1, indicated: 20.1, origin: { source: "Leitor de teste", captured_at: reading.captured_at } }],
  });
  assert.equal(reviewAutomaticReadings(batch([reading, reading]), points, "bar").status, "error");
  assert.equal(reviewAutomaticReadings(batch([{ ...reading, point_index: 2 }]), points, "bar").status, "error");
  assert.equal(reviewAutomaticReadings(batch([{ ...reading, captured_at: "today" }]), points, "bar").status, "error");
  assert.equal(reviewAutomaticReadings(batch([reading], "kPa"), points, "bar").status, "error");
});

test("validates the range and all mandatory points while accepting an extra point", () => {
  const instrument = { range_min: 0, range_max: 100, tolerance: 1 };
  const points = createCalibrationPoints(instrument, "As Found").map((point) => ({
    ...point, indicated: point.reference, uncertainty: 0.5,
  }));
  const custom = { ...points[0], reference: 10, indicated: 11 };
  assert.deepEqual(evaluateCalibrationPreview([...points, custom], instrument), {
    result: "Reprovado", maxError: 1.5,
  });
  assert.equal(evaluateCalibrationPreview([...points, points[0]], instrument), null);
  assert.equal(evaluateCalibrationPreview([...points, { ...custom, reference: 101 }], instrument), null);
  assert.equal(evaluateCalibrationPreview(points, { ...instrument, range_max: 0 }), null);
  assert.equal(evaluateCalibrationPreview([{ ...points[0], indicated: Infinity }, ...points.slice(1)], instrument), null);
});
