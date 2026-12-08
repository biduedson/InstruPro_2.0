import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = resolve(projectRoot, ".env");
const examplePath = resolve(projectRoot, ".env.example");

if (!existsSync(envPath)) {
  writeFileSync(envPath, readFileSync(examplePath, "utf8"), "utf8");
}

let lines = readFileSync(envPath, "utf8").split(/\r?\n/);

function getValue(name) {
  const line = lines.find((entry) => new RegExp(`^\\s*${name}\\s*=`).test(entry));

  if (!line) {
    return "";
  }

  const value = line.slice(line.indexOf("=") + 1).trim();
  return value.replace(/^["'](.*)["']$/, "$1");
}

function isPlaceholder(value) {
  return (
    value.length === 0 ||
    /^(SUA_|COLE_|CHANGE_ME|CHANGEME)/i.test(value)
  );
}

function setValue(name, value) {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matcher = new RegExp(`^\\s*${escapedName}\\s*=`);
  const line = `${name}="${value}"`;
  const index = lines.findIndex((entry) => matcher.test(entry));

  if (index === -1) {
    lines.push(line);
  } else {
    lines[index] = line;
  }
}

function signKey(role, secret) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iss: "supabase",
      ref: "instrupro-local",
      role,
      iat: issuedAt,
      exp: issuedAt + 10 * 365 * 24 * 60 * 60,
    }),
  ).toString("base64url");
  const input = `${header}.${payload}`;
  const signature = createHmac("sha256", secret)
    .update(input)
    .digest("base64url");

  return `${input}.${signature}`;
}

function hasValidSignature(key, role, secret) {
  const [header, payload, signature, ...rest] = key.split(".");

  if (!header || !payload || !signature || rest.length > 0) {
    return false;
  }

  const input = `${header}.${payload}`;
  const expectedSignature = createHmac("sha256", secret)
    .update(input)
    .digest();
  const actualSignature = Buffer.from(signature, "base64url");

  if (
    expectedSignature.length !== actualSignature.length ||
    !timingSafeEqual(expectedSignature, actualSignature)
  ) {
    return false;
  }

  try {
    const claims = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    return typeof claims === "object" && claims !== null && claims.role === role;
  } catch {
    return false;
  }
}

const postgresPasswordValue = getValue("POSTGRES_PASSWORD");
const postgresPassword = isPlaceholder(postgresPasswordValue)
  ? randomBytes(32).toString("base64url")
  : postgresPasswordValue;
const jwtSecretValue = getValue("JWT_SECRET");
const jwtSecret = isPlaceholder(jwtSecretValue)
  ? randomBytes(48).toString("hex")
  : jwtSecretValue;

if (jwtSecret.length < 32) {
  throw new Error("JWT_SECRET precisa ter pelo menos 32 caracteres.");
}

const anonKeyValue = getValue("ANON_KEY");
const anonKey =
  isPlaceholder(anonKeyValue) ||
  !hasValidSignature(anonKeyValue, "anon", jwtSecret)
  ? signKey("anon", jwtSecret)
  : anonKeyValue;
const serviceRoleKeyValue = getValue("SERVICE_ROLE_KEY");
const serviceRoleKey =
  isPlaceholder(serviceRoleKeyValue) ||
  !hasValidSignature(serviceRoleKeyValue, "service_role", jwtSecret)
  ? signKey("service_role", jwtSecret)
  : serviceRoleKeyValue;

const managedValues = {
  POSTGRES_PASSWORD: postgresPassword,
  JWT_SECRET: jwtSecret,
  ANON_KEY: anonKey,
  SERVICE_ROLE_KEY: serviceRoleKey,
  DATABASE_URL: `postgresql://postgres:${postgresPassword}@127.0.0.1:55322/postgres?schema=public`,
  DATABASE_URL_DOCKER: `postgresql://postgres:${postgresPassword}@db:5432/postgres?schema=public`,
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  NEXT_PUBLIC_SUPABASE_URL: "http://localhost:8000",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: anonKey,
  SUPABASE_INTERNAL_URL: "http://kong:8000",
};

for (const [name, value] of Object.entries(managedValues)) {
  setValue(name, value);
}

if (!lines.some((line) => /^\s*GOOGLE_AUTH_ENABLED\s*=/.test(line))) {
  setValue("GOOGLE_AUTH_ENABLED", "false");
}

writeFileSync(envPath, `${lines.join("\n").trimEnd()}\n`, "utf8");
console.log("Configuração local preparada em .env; chaves não foram exibidas.");
