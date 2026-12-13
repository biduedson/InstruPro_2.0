import { execFileSync } from "node:child_process";
import { createHash, createPrivateKey, createPublicKey, sign } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [version, commit, keyFile, destination] = process.argv.slice(2);
const versionPattern = /^(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})$/;
if (!versionPattern.test(version ?? "") || !/^[a-f0-9]{40}$/.test(commit ?? "") || !keyFile || !destination) {
  throw new Error("Usage: node package-release.mjs <version> <git-commit> <private-rsa-pem> <new-output-directory>");
}

const repository = fileURLToPath(new URL("../", import.meta.url));
const agent = execFileSync("git", ["show", commit + ":device-agent/cpg2500-agent.ps1"], { cwd: repository });
const declaredVersion = /^\$agentVersion = '([^']+)'\r?$/m.exec(agent.toString("utf8"))?.[1];
if (declaredVersion !== version) throw new Error("Release version does not match the agent script.");

const key = createPrivateKey(await readFile(keyFile));
if (key.asymmetricKeyType !== "rsa" || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 3072) {
  throw new Error("Use an RSA signing key of at least 3072 bits.");
}

const hash = (content) => createHash("sha256").update(content).digest("hex");
const json = (content) => Buffer.from(JSON.stringify(content) + "\n");
const base64 = (value) => Buffer.from(value, "base64url").toString("base64");
const publicKey = createPublicKey(key).export({ format: "jwk" });
const publisher = json({ modulus: base64(publicKey.n), exponent: base64(publicKey.e) });
const manifest = json({ format: 1, product: "calibsys-device-agent", version, commit, sha256: hash(agent) });
const signature = sign("sha256", manifest, key);
const target = resolve(destination);
await mkdir(target);
await Promise.all([
  writeFile(resolve(target, "agent.ps1"), agent, { flag: "wx" }),
  writeFile(resolve(target, "release.json"), manifest, { flag: "wx" }),
  writeFile(resolve(target, "release.sig"), signature, { flag: "wx" }),
  writeFile(resolve(target, "publisher.json"), publisher, { flag: "wx" }),
]);
process.stdout.write("Publisher SHA-256: " + hash(publisher) + "\n");
