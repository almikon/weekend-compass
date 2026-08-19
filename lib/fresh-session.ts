import { createHmac, timingSafeEqual } from "node:crypto";

export const FRESH_AUTH_COOKIE = "weekend-compass.reauth";

function secret(): string {
  return process.env.BETTER_AUTH_SECRET || "weekend-compass-development-only";
}

function signature(sessionToken: string, timestamp: number): string {
  return createHmac("sha256", secret()).update(`${sessionToken}|${timestamp}`).digest("base64url");
}

export function createFreshAuthValue(sessionToken: string, now = Date.now()): string {
  return `${now}.${signature(sessionToken, now)}`;
}

export function isFreshAuthValue(value: string | undefined, sessionToken: string, maxAgeSeconds: number, now = Date.now()): boolean {
  if (!value) return false;
  const [timestampText, supplied] = value.split(".");
  const timestamp = Number(timestampText);
  if (!Number.isFinite(timestamp) || timestamp > now || now - timestamp > maxAgeSeconds * 1_000 || !supplied) return false;
  const expected = signature(sessionToken, timestamp);
  const left = Buffer.from(supplied); const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function cookieValue(request: Request, name: string): string | undefined {
  return request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
}
