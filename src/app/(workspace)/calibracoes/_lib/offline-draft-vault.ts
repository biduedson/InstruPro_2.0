import { z } from "zod";
import { offlineDraftSchema, type OfflineDraft } from "./offline-draft";

const PREFIX = "calibsys:offline:v1:";
const MAX_DRAFTS = 8;
const encoder = new TextEncoder();
const envelopeSchema = z.object({ nonce: z.string(), data: z.string() });
const vaultSchema = envelopeSchema.extend({ salt: z.string() });

function encode(bytes: Uint8Array): string {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}

function decode(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

export function offlineVaultScope(accountId: string, workspaceUnitId?: string): string {
  return PREFIX + accountId + ":" + (workspaceUnitId ?? "personal") + ":";
}

async function getKey(secret: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", encoder.encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600_000, hash: "SHA-256" },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}

function vaultKeys(scope: string): string[] {
  return Object.keys(localStorage).filter((key) => key.startsWith(scope + "draft:"));
}

export type OfflineVaultEntry = { key: string; encrypted: string; draft: OfflineDraft };

export async function removeOfflineEntry(scope: string, entry: OfflineVaultEntry): Promise<void> {
  await navigator.locks.request(scope, () => {
    if (localStorage.getItem(entry.key) === entry.encrypted) localStorage.removeItem(entry.key);
  });
}

export async function clearOfflineVault(scope: string): Promise<void> {
  await navigator.locks.request(scope, () => {
    for (const key of vaultKeys(scope)) localStorage.removeItem(key);
    localStorage.removeItem(scope + "configuration");
  });
}

export async function unlockOfflineVault(scope: string, secret: string): Promise<CryptoKey> {
  if (!crypto.subtle || !navigator.locks) throw new Error("Secure storage unavailable");
  return navigator.locks.request(scope, async () => {
    const stored = localStorage.getItem(scope + "configuration");
    const config = stored ? vaultSchema.parse(JSON.parse(stored)) : null;
    const salt = config ? decode(config.salt) : crypto.getRandomValues(new Uint8Array(16));
    const key = await getKey(secret, salt);
    if (config) {
      await decrypt(scope, key, config);
    } else {
      const proof = await encrypt(scope, key, new Uint8Array());
      localStorage.setItem(scope + "configuration", JSON.stringify({ ...proof, salt: encode(salt) }));
    }
    return key;
  });
}

async function encrypt(label: string, key: CryptoKey, raw: Uint8Array<ArrayBuffer>) {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, additionalData: encoder.encode(label) }, key, raw,
  );
  return { nonce: encode(nonce), data: encode(new Uint8Array(data)) };
}

function decrypt(label: string, key: CryptoKey, { nonce, data }: z.infer<typeof envelopeSchema>) {
  return crypto.subtle.decrypt(
    { name: "AES-GCM", iv: decode(nonce), additionalData: encoder.encode(label) }, key, decode(data),
  );
}

export async function readOfflineVault(scope: string, key: CryptoKey): Promise<OfflineVaultEntry[]> {
  const entries = await Promise.all(vaultKeys(scope).map(async (storageKey) => {
    const encrypted = localStorage.getItem(storageKey);
    if (!encrypted) return null;
    const raw = await decrypt(storageKey, key, envelopeSchema.parse(JSON.parse(encrypted)));
    const draft = offlineDraftSchema.parse(JSON.parse(new TextDecoder().decode(raw)));
    if (storageKey !== offlineVaultScope(draft.accountId, draft.payload.workspace_unit_id) + "draft:" + draft.identity.id) {
      throw new Error("Draft outside vault");
    }
    return { key: storageKey, encrypted, draft };
  }));
  return entries.filter((entry) => entry !== null).sort((a, b) => a.draft.queuedAt.localeCompare(b.draft.queuedAt));
}

export async function writeOfflineDraft(scope: string, key: CryptoKey, draft: OfflineDraft): Promise<void> {
  if (offlineVaultScope(draft.accountId, draft.payload.workspace_unit_id) !== scope) throw new Error("Draft outside vault");
  const storageKey = scope + "draft:" + draft.identity.id;
  const raw = encoder.encode(JSON.stringify(offlineDraftSchema.parse(draft)));
  if (raw.byteLength > 128_000) throw new Error("Draft too large");
  const encrypted = await encrypt(storageKey, key, raw);
  await navigator.locks.request(scope, async () => {
    const config = vaultSchema.parse(JSON.parse(localStorage.getItem(scope + "configuration") ?? "null"));
    await decrypt(scope, key, config);
    if (!localStorage.getItem(storageKey) && vaultKeys(scope).length >= MAX_DRAFTS) throw new Error("Vault full");
    localStorage.setItem(storageKey, JSON.stringify(encrypted));
  });
}
