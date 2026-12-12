import assert from "node:assert/strict";
import { test } from "node:test";
import { getOperationalDate } from "../src/lib/operational-date.ts";
import { getCalibrationStatus } from "../src/types/calibration.ts";

test("uses the São Paulo date across a UTC day and year boundary", () => {
  assert.equal(getOperationalDate(new Date("2027-01-01T02:59:59Z")), "2026-12-31");
  assert.equal(getOperationalDate(new Date("2027-01-01T03:00:00Z")), "2027-01-01");
  assert.equal(getOperationalDate(new Date("2028-03-01T00:30:00Z")), "2028-02-29");
});

test("preserves the inclusive 30-day planning window", () => {
  const statusOn = (due) => getCalibrationStatus(
    { next_calibration: due, last_result: null },
    "2028-02-29",
  );
  assert.equal(statusOn("2028-02-28"), "Vencido");
  assert.equal(statusOn("2028-02-29"), "Próximo do vencimento");
  assert.equal(statusOn("2028-03-30"), "Próximo do vencimento");
  assert.equal(statusOn("2028-03-31"), "Em dia");
});
