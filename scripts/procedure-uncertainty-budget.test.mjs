import assert from "node:assert/strict";
import { test } from "node:test";
import { budgetEditorSchema, budgetFormSchema, calculateUncertainty } from "../src/app/(workspace)/procedimentos/_lib/uncertainty-budget.ts";
import { endpointLinearity, hysteresis, indicationCorrection, indicationError, sampleRepeatability } from "../src/app/(workspace)/procedimentos/_lib/metrology-reference.ts";

const budget = {
  coverage_factor: "2",
  components: [
    { description: "Standard", unit: "bar", basis: "standard", magnitude: "1", sensitivity: "-2", source_coverage_factor: "" },
    { description: "Resolution", unit: "bar", basis: "rectangular", magnitude: "3", sensitivity: "0,5", source_coverage_factor: "" },
    { description: "Environment", unit: "bar", basis: "triangular", magnitude: "6", sensitivity: "0.5", source_coverage_factor: "" },
    { description: "Certificate", unit: "bar", basis: "expanded", magnitude: "2", sensitivity: "0.5", source_coverage_factor: "2" },
  ],
};

test("converts inputs and combines independent uncertainties before applying k", () => {
  const input = budgetFormSchema.parse(JSON.stringify(budget));
  const result = calculateUncertainty(input);
  assert.ok(Math.abs(result.combined - Math.sqrt(6.5)) < 1e-12);
  assert.ok(Math.abs(result.expanded - 2 * Math.sqrt(6.5)) < 1e-12);
  assert.equal(budgetEditorSchema.parse({ coverage_factor: "2", components: [] }), null);
  assert.equal(budgetFormSchema.safeParse("invalid").success, false);
  assert.equal(budgetEditorSchema.safeParse({
    ...budget, components: [{ ...budget.components[3], source_coverage_factor: "" }],
  }).success, false);
});

test("reference cases preserve the sign of error and correction", () => {
  assert.equal(indicationError(50, 52), 2);
  assert.equal(indicationCorrection(50, 52), -2);
  assert.equal(hysteresis(52, 55), 3);
  assert.equal(hysteresis(55, 52), 3);
});

test("uses sample repeatability and a line through the endpoints", () => {
  assert.equal(sampleRepeatability([49, 50, 51]), 1);
  assert.equal(sampleRepeatability([50]), null);
  assert.equal(endpointLinearity([
    { reference: 100, indicated: 102 }, { reference: 0, indicated: 2 }, { reference: 50, indicated: 54 },
  ]), 2);
  assert.equal(endpointLinearity([
    { reference: 0, indicated: 2 }, { reference: 0, indicated: 3 }, { reference: 100, indicated: 102 },
  ]), null);
});
