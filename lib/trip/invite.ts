import { createHash } from "node:crypto";

export const inviteCookie = "wc-trip";

export function inviteExpiry(code?: string, list = process.env.TRIP_INVITATIONS, now = Date.now()) {
  if (!code || !/^[\w-]{32,128}$/.test(code)) return null;
  const digest = createHash("sha256").update(code).digest("hex");
  for (const entry of (list ?? "").split(",")) {
    const [hash, end] = entry.trim().split("@");
    const expires = Date.parse(end);
    if (hash === digest && expires > now) return new Date(expires);
  }
  return null;
}
