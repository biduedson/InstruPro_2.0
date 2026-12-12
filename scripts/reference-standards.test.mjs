import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/types/calibration") {
      return nextResolve(new URL("../src/types/calibration.ts", import.meta.url).href, context);
    }
    if (specifier === "./reference-impact") {
      return nextResolve("./reference-impact.ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const { standardInputSchema, certificateInputSchema, certificateRowSchema } = await import(
  "../src/app/(workspace)/padroes/_lib/reference-standard-schema.ts"
);

const range = { quantity: "Pressão", unit: "bar", range_min: "0", range_max: "100" };
const standard = {
  ...range, code: "PAD-01", description: "Referência", manufacturer: "", model: "",
  serial_number: "", location: "", status: "Ativo", uncertainty: "", resolution: "",
};
const certificate = {
  ...range, issuer: "Laboratório", certificate_number: "CERT-01", revision: "1",
  issued_on: "2026-01-01", valid_until: "2026-12-31", uncertainty: "0",
  scope: "Pressão estática", results: "", traceability: "Rastreabilidade", document_url: "",
};

test("preserves zero in range and optional measurement fields", () => {
  const parsed = standardInputSchema.parse(standard);
  assert.equal(parsed.range_min, 0);
  assert.equal(parsed.resolution, null);
  assert.equal(parsed.uncertainty, null);
  assert.equal(standardInputSchema.safeParse({ ...standard, range_min: "" }).success, false);
  assert.equal(standardInputSchema.safeParse({ ...standard, resolution: "0" }).success, false);
});

test("validates certificate dates, scope, revision and document reference", () => {
  const parsed = certificateInputSchema.parse(certificate);
  assert.equal(parsed.uncertainty, 0);
  assert.equal(parsed.document_url, null);
  assert.equal(certificateRowSchema.safeParse({ ...parsed, id: "cafebabe-0000-4000-8000-000000000000" }).success, true);
  for (const invalid of [
    { valid_until: "2025-01-01" }, { issued_on: "2026-02-30" }, { revision: "1.1" },
    { range_max: "-1" }, { uncertainty: "" }, { document_url: "http://example.com/cert.pdf" },
  ]) {
    assert.equal(certificateInputSchema.safeParse({ ...certificate, ...invalid }).success, false);
  }
});

test("accepts electrical quantities in standards and certificates", () => {
  for (const [quantity, unit] of [["Tensão elétrica", "V"], ["Corrente elétrica", "mA"], ["Resistência elétrica", "Ω"]]) {
    assert.equal(standardInputSchema.parse({ ...standard, quantity, unit }).quantity, quantity);
    assert.equal(certificateInputSchema.parse({ ...certificate, quantity, unit }).unit, unit);
  }
});
