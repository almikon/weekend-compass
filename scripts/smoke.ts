export {};

const baseUrl = process.env.SMOKE_BASE_URL?.replace(/\/$/, "");
if (!baseUrl) throw new Error("SMOKE_BASE_URL is required");

const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(10_000) });
if (!response.ok) throw new Error(`Health endpoint returned ${response.status}`);
const body = await response.json() as { service?: string; status?: string };
if (body.service !== "weekend-compass" || !["ok", "degraded"].includes(body.status ?? "")) {
  throw new Error("Health response contract is invalid");
}
console.log(`Smoke passed for ${new URL(baseUrl).origin} (${body.status}).`);
