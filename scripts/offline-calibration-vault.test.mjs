import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/types/calibration") {
      return nextResolve(new URL("../src/types/calibration.ts", import.meta.url).href, context);
    }
    if (["./offline-draft", "./execution-draft", "./calibration-schema", "./calibration-reading-origin"].includes(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const vault = await import("../src/app/(workspace)/calibracoes/_lib/offline-draft-vault.ts");

test("persists an encrypted snapshot and safely retries or discards the matching copy", async (context) => {
  context.mock.method(navigator.locks, "request", async (_scope, action) => action());
  const storage = Object.create({
    getItem(name) { return Object.hasOwn(this, name) ? this[name] : null; },
    setItem(name, value) { this[name] = value; },
    removeItem(name) { delete this[name]; },
  });
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  context.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
  });
  const accountId = crypto.randomUUID();
  const scope = vault.offlineVaultScope(accountId);
  const key = await vault.unlockOfflineVault(scope, "synthetic test phrase for private device");
  await assert.rejects(vault.unlockOfflineVault(scope, "incorrect empty vault attempt"));
  const draft = {
    accountId,
    operationId: crypto.randomUUID(),
    identity: { id: crypto.randomUUID(), version: null },
    queuedAt: new Date().toISOString(),
    payload: {
      instrument_id: crypto.randomUUID(), execution_date: "2026-12-13",
      technician: "Synthetic operator", company: "", client: "", standard: "",
      traceability: "", procedure: "", ambient_temperature: "", humidity: "", observations: "Private fixture",
      points: [{ reference: 0, indicated: 2, uncertainty: null, phase: "As Found", cycle: "Ascendente", signal: null }],
    },
  };
  await vault.writeOfflineDraft(scope, key, draft);
  const recoveredKey = await vault.unlockOfflineVault(scope, "synthetic test phrase for private device");
  const [entry] = await vault.readOfflineVault(scope, recoveredKey);
  assert.deepEqual(entry.draft, draft);
  assert.doesNotMatch(entry.encrypted, /Private fixture|Synthetic operator/);

  const otherScope = vault.offlineVaultScope(crypto.randomUUID());
  await assert.rejects(vault.writeOfflineDraft(otherScope, key, draft));
  await vault.writeOfflineDraft(scope, key, { ...draft, operationId: crypto.randomUUID() });
  await vault.removeOfflineEntry(scope, entry);
  assert.equal((await vault.readOfflineVault(scope, key)).length, 1);
  await vault.clearOfflineVault(scope);
  assert.deepEqual(await vault.readOfflineVault(scope, key), []);
  await assert.rejects(vault.writeOfflineDraft(scope, key, draft));
});
