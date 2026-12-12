import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesCalibration } from "../src/app/(workspace)/calibracoes/_lib/reference-choice.ts";

const instrument = { variable: "Pressão", unit: "bar", range_min: 0, range_max: 100 };
const coverage = { quantity: "Pressão", unit: "bar", range_min: 0, range_max: 100 };
const certificate = {
  ...coverage, issued_on: "2026-01-01", valid_until: "2026-12-31",
  standard: { ...coverage, status: "Ativo" },
};

test("includes the issuance and expiration dates", () => {
  assert.equal(matchesCalibration(certificate, instrument, "2026-01-01"), true);
  assert.equal(matchesCalibration(certificate, instrument, "2026-12-31"), true);
  assert.equal(matchesCalibration(certificate, instrument, "2027-01-01"), false);
});

test("requires an active standard and matching coverage from both records", () => {
  assert.equal(matchesCalibration({ ...certificate, unit: "kPa" }, instrument, "2026-01-01"), false);
  assert.equal(matchesCalibration({ ...certificate, range_max: 99 }, instrument, "2026-01-01"), false);
  assert.equal(matchesCalibration({
    ...certificate, standard: { ...certificate.standard, quantity: "Temperatura" },
  }, instrument, "2026-01-01"), false);
  assert.equal(matchesCalibration({
    ...certificate, standard: { ...certificate.standard, status: "Suspenso" },
  }, instrument, "2026-01-01"), false);
});

test("includes expired revisions only when administrative exception is available", () => {
  assert.equal(matchesCalibration(certificate, instrument, "2027-01-01", true), true);
  assert.equal(matchesCalibration(certificate, instrument, "2025-12-31", true), false);
  assert.equal(matchesCalibration({ ...certificate, range_max: 99 }, instrument, "2027-01-01", true), false);
});
