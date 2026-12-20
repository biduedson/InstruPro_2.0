import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/certificate-verification-path" || specifier === "@/lib/instrument-path") {
      return nextResolve(new URL("../src/lib/" + specifier.split("/").at(-1) + ".ts", import.meta.url).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { completeCertificatePath, getCompleteCertificateReturnPath } = await import("../src/lib/certificate-verification-path.ts");
const { getProfileCompletionPath, getProfileReturnPath } = await import("../src/lib/profile-completion-path.ts");

const code = "dafbca59-6480-4d4e-853f-241eeae2e5d0";
const certificatePath = completeCertificatePath(code);

test("preserves the exact certificate verification code through profile completion", () => {
  assert.equal(getCompleteCertificateReturnPath(certificatePath), certificatePath);
  assert.equal(getProfileReturnPath(certificatePath), certificatePath);
  assert.equal(getProfileCompletionPath(certificatePath), "/completar-perfil?" + new URLSearchParams({ retorno: certificatePath }));
});

test("only accepts a certificate verification route with a UUID and no query or extra segments", () => {
  for (const value of [null, "https://example.test" + certificatePath, "//example.test" + certificatePath,
    certificatePath + "?next=https://example.test", certificatePath + "/outro", certificatePath + "#outro",
    "/certificado-completo/../login", "/certificado-completo/%2f" + code]) {
    assert.equal(getCompleteCertificateReturnPath(value), null);
  }
});
