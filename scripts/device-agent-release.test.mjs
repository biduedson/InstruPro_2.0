import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const collector = fileURLToPath(new URL("../device-agent/cpg2500-agent.ps1", import.meta.url));
const manager = fileURLToPath(new URL("../device-agent/manage-agent.ps1", import.meta.url));
const packager = fileURLToPath(new URL("../device-agent/package-release.mjs", import.meta.url));
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const psQuote = (value) => "'" + value.replaceAll("'", "''") + "'";

test("Windows agent verifies release, survives a bad update, rolls back and uninstalls", {
  skip: process.platform !== "win32",
  timeout: 60000,
}, () => {
  const parent = tmpdir();
  const fixture = mkdtempSync(join(parent, "instrupro-agent-test-"));
  const env = { ...process.env, LOCALAPPDATA: fixture };
  function run(argumentsText, message) {
    return runPowerShell("& " + psQuote(manager) + " " + argumentsText, message);
  }
  function runPowerShell(command, message) {
    const encoded = Buffer.from("$ErrorActionPreference = 'Stop'; " + command, "utf16le").toString("base64");
    const processResult = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded], {
      env, encoding: "utf8", timeout: 10000, windowsHide: true,
    });
    assert.ifError(processResult.error);
    if (message) {
      assert.notEqual(processResult.status, 0, processResult.stdout);
      assert.match(processResult.stderr, message);
    } else {
      assert.equal(processResult.status, 0, processResult.stderr);
    }
    return processResult.stdout.trim();
  }

  try {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 3072 });
    const keyPath = join(fixture, "test-key.pem");
    writeFileSync(keyPath, privateKey.export({ type: "pkcs8", format: "pem" }));
    const first = join(fixture, "first");
    const second = join(fixture, "second");
    const source = join(fixture, "source");
    const agentDirectory = join(source, "device-agent");
    mkdirSync(agentDirectory, { recursive: true });
    copyFileSync(collector, join(agentDirectory, "cpg2500-agent.ps1"));
    const buildScript = join(agentDirectory, "package-release.mjs");
    copyFileSync(packager, buildScript);
    function git(...args) {
      const result = spawnSync("git", ["-C", source, ...args], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      return result.stdout.trim();
    }
    git("init", "-q");
    git("add", "device-agent/cpg2500-agent.ps1");
    git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.test", "-c", "commit.gpgsign=false", "commit", "-qm", "fixture");
    const commit = git("rev-parse", "HEAD");
    writeFileSync(join(agentDirectory, "cpg2500-agent.ps1"), "uncommitted changes");
    const packed = spawnSync(process.execPath, [buildScript, "0.1.0", commit, keyPath, first], { encoding: "utf8" });
    assert.equal(packed.status, 0, packed.stderr);
    const publisher = readFileSync(join(first, "publisher.json"));
    const pin = hash(publisher);
    assert.match(packed.stdout, new RegExp(pin));
    const agent = readFileSync(join(first, "agent.ps1"));
    const install = (folder, fingerprint = "") => "-Action Install -PackagePath " + psQuote(folder) +
      (fingerprint ? " -PublisherSha256 " + psQuote(fingerprint) : "");

    run(install(first, "0".repeat(64)), /Publisher fingerprint mismatch/);
    assert.deepEqual(JSON.parse(run("-Action Status")), { installed: false });
    assert.equal(JSON.parse(run(install(first, pin))).version, "0.1.0");
    assert.equal(JSON.parse(run("-Action Status")).commit, commit);
    const diagnostic = JSON.parse(run("-Action Run -AgentOptions @{SelfTest = $true}"));
    assert.deepEqual(diagnostic, { version: "0.1.0", source: "simulator", reading: { value: 125, unit: "kPa" } });
    const ports = JSON.parse(run("-Action Run -AgentOptions @{ListPorts = $true}"));
    assert.equal(ports.version, "0.1.0");
    assert.ok(Array.isArray(ports.ports));

    const output = join(fixture, "reading.csv");
    const emulatedPort = [
      "function New-Object($type, $arguments) {",
      "if ($type -ne 'IO.Ports.SerialPort') { return Microsoft.PowerShell.Utility\\New-Object $type }",
      "$data = [Text.Encoding]::ASCII.GetBytes(\"-1.25E+01,kPa`r`n\")",
      "$port = [pscustomobject]@{ Data=$data; Index=0; ReadTimeout=0; WriteTimeout=0 }",
      "$port | Add-Member ScriptMethod Open {}",
      "$port | Add-Member ScriptMethod DiscardInBuffer {}",
      "$port | Add-Member ScriptMethod Write { param($query); if ($query -cne \"?`r\") { throw 'Unexpected query' } }",
      "$port | Add-Member ScriptMethod ReadByte { $i=$this.Index; $this.Index++; $this.Data[$i] }",
      "$port | Add-Member ScriptMethod Dispose {}",
      "return $port",
      "}",
    ].join("\n");
    const capture = emulatedPort + "\n& " + psQuote(collector) + " -PortName COM42 -OutputCsv " + psQuote(output) + " -Reference 0";
    const result = JSON.parse(runPowerShell(capture));
    assert.deepEqual(result.reading, { value: -12.5, unit: "kPa" });
    assert.match(readFileSync(output, "utf8"), /"As Found","Ascendente","0","","","-12.5","kPa",/);
    runPowerShell(capture, /reading\.csv/);

    mkdirSync(second);
    writeFileSync(join(second, "publisher.json"), publisher);
    const next = Buffer.from(agent.toString("utf8").replace("$agentVersion = '0.1.0'", "$agentVersion = '0.2.0'"));
    const release = Buffer.from(JSON.stringify({
      format: 1, product: "calibsys-device-agent", version: "0.2.0", commit: "b".repeat(40), sha256: hash(next),
    }));
    writeFileSync(join(second, "release.json"), release);
    writeFileSync(join(second, "release.sig"), Buffer.alloc(384));
    writeFileSync(join(second, "agent.ps1"), next);
    run(install(second), /Invalid release signature/);

    const signature = sign("sha256", release, privateKey);
    writeFileSync(join(second, "release.sig"), signature);
    writeFileSync(join(second, "agent.ps1"), agent);
    run(install(second), /Agent checksum mismatch/);
    assert.equal(JSON.parse(run("-Action Status")).version, "0.1.0");

    writeFileSync(join(second, "agent.ps1"), next);
    assert.equal(JSON.parse(run(install(second))).version, "0.2.0");
    assert.equal(JSON.parse(run(install(second))).version, "0.2.0");
    assert.equal(JSON.parse(run("-Action Status")).previous, "0.1.0");
    run(install(first), /Use Rollback/);
    run("-Action Rollback");
    assert.equal(run("-Action Run"), "0.1.0");

    const installed = join(fixture, "CalibSys", "DeviceBridge", "versions", "0.1.0", "agent.ps1");
    writeFileSync(installed, next);
    run("-Action Run", /Agent checksum mismatch/);
    run("-Action Rollback");
    assert.equal(run("-Action Run"), "0.2.0");
    run("-Action Uninstall");
    run("-Action Uninstall");
    assert.deepEqual(JSON.parse(run("-Action Status")), { installed: false });
  } finally {
    if (/^instrupro-agent-test-[a-zA-Z0-9]+$/.test(relative(parent, fixture))) rmSync(fixture, { recursive: true, force: true });
  }
});
