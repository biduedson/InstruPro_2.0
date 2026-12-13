import assert from "node:assert/strict";
import { test } from "node:test";
import { runAlertCycle, sendAlertEmail } from "./calibration-alert-worker.mjs";

const item = { id: "fixture", claim_token: "lease", recipient_email: "operator@example.test",
  instrument_tag: "P-04", stage: "overdue", due_on: "2026-12-13" };
const config = { emailKey: "fixture", sender: "Alerts <sender@example.test>", siteUrl: "https://calibration.example.test" };

test("email uses a stable delivery key and stores provider acceptance separately", async () => {
  const sent = await sendAlertEmail(async (url, request) => {
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(request.headers["Idempotency-Key"], "calibration-alert/fixture");
    const body = JSON.parse(request.body);
    assert.deepEqual(body.to, ["operator@example.test"]);
    assert.match(body.text, /13\/12\/2026/);
    return Response.json({ id: "provider-receipt" });
  }, item, config);
  assert.deepEqual(sent, { outcome: "accepted", receipt: "provider-receipt" });
});

test("email retries temporary faults and stays failed after a permanent provider rejection", async () => {
  const send = (status) => sendAlertEmail(async () => new Response(null, { status }), item, config);
  assert.deepEqual(await send(429), { outcome: "retry", reason: "provider_http_429" });
  assert.deepEqual(await send(503), { outcome: "retry", reason: "provider_http_503" });
  assert.deepEqual(await send(403), { outcome: "failed", reason: "provider_http_403" });
  assert.deepEqual(await send(200), { outcome: "retry", reason: "provider_unreachable" });
});

test("without external email configuration the worker only generates alerts", async () => {
  const calls = [];
  await runAlertCycle(async (name) => calls.push(name), null);
  assert.deepEqual(calls, ["generate_calibration_alerts"]);
});

test("worker acknowledges the lease belonging to the claimed delivery", async () => {
  const calls = [];
  let claimed = false;
  const rpc = async (name, body) => {
    calls.push([name, body]);
    if (name !== "claim_calibration_alert_email" || claimed) return [];
    claimed = true;
    return [item];
  };
  await runAlertCycle(rpc, async () => ({ outcome: "retry", reason: "provider_http_429" }));
  assert.deepEqual(calls, [
    ["generate_calibration_alerts", undefined],
    ["claim_calibration_alert_email", undefined],
    ["finish_calibration_alert_email", { target_alert: "fixture", token: "lease", outcome: "retry", reason: "provider_http_429" }],
    ["claim_calibration_alert_email", undefined],
  ]);
});
