import { pathToFileURL } from "node:url";
import { setTimeout as wait } from "node:timers/promises";

const stages = {
  upcoming: "Calibração próxima do vencimento",
  overdue: "Calibração vencida",
  escalated: "Escalonamento de calibração vencida",
};

export async function sendAlertEmail(fetcher, email, config) {
  const subject = stages[email.stage];
  const dueOn = email.due_on.split("-").reverse().join("/");
  try {
    const response = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + config.emailKey,
        "Content-Type": "application/json",
        "Idempotency-Key": "calibration-alert/" + email.id,
      },
      body: JSON.stringify({
        from: config.sender,
        to: [email.recipient_email],
        subject,
        text: [subject, "Instrumento: " + email.instrument_tag, "Vencimento: " + dueOn,
          new URL("/alertas", config.siteUrl).href].join("\n"),
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      const retry = [408, 409, 425, 429].includes(response.status) || response.status >= 500;
      return { outcome: retry ? "retry" : "failed", reason: "provider_http_" + response.status };
    }
    const result = await response.json();
    if (typeof result?.id !== "string" || !result.id || result.id.length > 120) {
      return { outcome: "retry", reason: "provider_missing_receipt" };
    }
    return { outcome: "accepted", receipt: result.id };
  } catch {
    return { outcome: "retry", reason: "provider_unreachable" };
  }
}

export async function runAlertCycle(rpc, sendEmail) {
  await rpc("generate_calibration_alerts");
  if (!sendEmail) return;
  for (let index = 0; index < 25; index += 1) {
    const [email] = await rpc("claim_calibration_alert_email");
    if (!email) return;
    const result = await sendEmail(email);
    await rpc("finish_calibration_alert_email", {
      target_alert: email.id, token: email.claim_token, ...result,
    });
  }
}

function readConfiguration(environment) {
  const { SUPABASE_INTERNAL_URL, SERVICE_ROLE_KEY, NEXT_PUBLIC_SITE_URL, ALERT_EMAIL_RESEND_API_KEY, ALERT_EMAIL_FROM } = environment;
  if (!SUPABASE_INTERNAL_URL || !SERVICE_ROLE_KEY || !NEXT_PUBLIC_SITE_URL) {
    throw new Error("Alert worker requires SUPABASE_INTERNAL_URL, SERVICE_ROLE_KEY and NEXT_PUBLIC_SITE_URL.");
  }
  return {
    apiUrl: new URL(SUPABASE_INTERNAL_URL), siteUrl: new URL(NEXT_PUBLIC_SITE_URL), serviceKey: SERVICE_ROLE_KEY,
    emailKey: ALERT_EMAIL_RESEND_API_KEY?.trim(), sender: ALERT_EMAIL_FROM?.trim(),
  };
}

async function runWorker(once) {
  const config = readConfiguration(process.env);
  const rpc = async (name, body = {}) => {
    const response = await fetch(new URL("/rest/v1/rpc/" + name, config.apiUrl), {
      method: "POST",
      headers: { apikey: config.serviceKey, Authorization: "Bearer " + config.serviceKey, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(name + " returned HTTP " + response.status);
    return response.json();
  };
  const email = config.emailKey && config.sender ? (item) => sendAlertEmail(fetch, item, config) : null;
  if (once) {
    await runAlertCycle(rpc, email);
    return;
  }
  while (true) {
    try {
      await runAlertCycle(rpc, email);
    } catch {
      console.error("Calibration alert cycle failed. It will retry in one minute.");
    }
    await wait(60000);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runWorker(process.argv.includes("--once")).catch(() => {
    console.error("Calibration alert worker failed to start or complete its requested cycle.");
    process.exitCode = 1;
  });
}
