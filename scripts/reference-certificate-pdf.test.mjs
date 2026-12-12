import assert from "node:assert/strict";
import { test } from "node:test";
import { isReferencePdf, MAX_REFERENCE_PDF_BYTES } from "../src/app/(workspace)/padroes/_lib/reference-certificate-pdf.ts";

test("validates file size and PDF signature instead of trusting the filename", async () => {
  assert.equal(await isReferencePdf(new File(["%PDF-1.7"], "cert.pdf")), true);
  assert.equal(await isReferencePdf(new File(["text"], "cert.pdf", { type: "application/pdf" })), false);
  assert.equal(await isReferencePdf(new File(["%PDF-"], "cert.pdf")), false);
  assert.equal(await isReferencePdf(new File(["%PDF-", new Uint8Array(MAX_REFERENCE_PDF_BYTES)], "cert.pdf")), false);
});
