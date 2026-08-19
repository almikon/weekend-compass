const environment = process.env.APP_ENV ?? "development";
const errors: string[] = [];

function requireSecret(name: string, minimumLength = 1) {
  const value = process.env[name]?.trim();
  if (!value || value.length < minimumLength) errors.push(`${name} is missing or too short`);
}

if (!["development", "test", "preview", "staging", "production"].includes(environment)) {
  errors.push("APP_ENV must be development, test, preview, staging, or production");
}

if (["staging", "production"].includes(environment)) {
  requireSecret("DATABASE_URL");
  requireSecret("REDIS_URL");
  requireSecret("BETTER_AUTH_SECRET", 32);
  requireSecret("RATE_LIMIT_HMAC_SECRET", 32);
  requireSecret("BETTER_AUTH_URL");
  requireSecret("NEXT_PUBLIC_APP_URL");
  requireSecret("GOOGLE_CLIENT_ID");
  requireSecret("GOOGLE_CLIENT_SECRET");
  requireSecret("APP_USER_AGENT");
  requireSecret("DEPLOYMENT_REGION");
  if (process.env.AUTH_EMAIL_ENABLED === "true") {
    requireSecret("AUTH_EMAIL_FROM");
    requireSecret("RESEND_API_KEY");
  }
  if (process.env.AUTH_PASSKEY_ENABLED === "true") {
    requireSecret("AUTH_PASSKEY_RP_ID");
    requireSecret("AUTH_PASSKEY_ORIGIN");
  }
  if ((process.env.ROUTING_API_BASE_URL ?? "").includes("router.project-osrm.org")) {
    errors.push("ROUTING_API_BASE_URL must not use the public demo endpoint");
  }
}

if (["staging", "production"].includes(environment) && process.env.REDIS_URL && !process.env.REDIS_URL.startsWith("rediss://")) errors.push("REDIS_URL must use TLS (rediss://)");

try {
  if (process.env.BETTER_AUTH_URL && process.env.NEXT_PUBLIC_APP_URL && new URL(process.env.BETTER_AUTH_URL).origin !== new URL(process.env.NEXT_PUBLIC_APP_URL).origin) errors.push("BETTER_AUTH_URL and NEXT_PUBLIC_APP_URL origins must match");
  if (process.env.AUTH_PASSKEY_ORIGIN && process.env.BETTER_AUTH_URL && new URL(process.env.AUTH_PASSKEY_ORIGIN).origin !== new URL(process.env.BETTER_AUTH_URL).origin) errors.push("AUTH_PASSKEY_ORIGIN must match BETTER_AUTH_URL origin");
} catch { /* URL errors are reported below */ }

for (const name of ["DATABASE_URL", "REDIS_URL", "BETTER_AUTH_URL", "NEXT_PUBLIC_APP_URL"] as const) {
  const value = process.env[name];
  if (value) {
    try { new URL(value); } catch { errors.push(`${name} must be a valid URL`); }
  }
}

if (errors.length) {
  console.error(`Environment ${environment} is invalid:\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log(`Environment ${environment} is valid; secret values were not printed.`);
