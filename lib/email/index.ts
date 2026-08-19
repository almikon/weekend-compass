import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { logServer } from "../logger";
import type { AuthEmailMessage, EmailSender } from "./contracts";
import { ResendEmailSender } from "./resend";
import { recordAuthEmail, type EmailPurpose } from "../auth-observability";

export interface AuthEmailConfig {
  enabled: boolean;
  provider: "resend";
  from?: string;
  apiKey?: string;
  verificationTtlSeconds: number;
  resetTtlSeconds: number;
}

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getAuthEmailConfig(env: NodeJS.ProcessEnv = process.env): AuthEmailConfig {
  const enabled = env.AUTH_EMAIL_ENABLED === "true";
  const provider = (env.AUTH_EMAIL_PROVIDER?.trim() || "resend") as "resend";
  const config = {
    enabled,
    provider,
    from: env.AUTH_EMAIL_FROM?.trim() || undefined,
    apiKey: env.RESEND_API_KEY?.trim() || undefined,
    verificationTtlSeconds: positiveInteger(env.AUTH_VERIFICATION_TOKEN_TTL_SECONDS, 3_600),
    resetTtlSeconds: positiveInteger(env.AUTH_RESET_TOKEN_TTL_SECONDS, 3_600),
  };
  if (provider !== "resend") throw new Error("Unsupported AUTH_EMAIL_PROVIDER");
  if (enabled && (!config.from || !config.apiKey)) throw new Error("AUTH_EMAIL_ENABLED requires AUTH_EMAIL_FROM and RESEND_API_KEY");
  return config;
}

class NoopEmailSender implements EmailSender {
  async send() { return { provider: "noop" as const, requestId: randomUUID() }; }
}

export function createEmailSender(config = getAuthEmailConfig()): EmailSender {
  return config.enabled ? new ResendEmailSender(config.apiKey!, config.from!) : new NoopEmailSender();
}

export async function deliverAuthEmail(message: AuthEmailMessage, sender = createEmailSender()): Promise<void> {
  const started = performance.now();
  const purpose = message.template.replaceAll("-", "_") as EmailPurpose;
  try {
    const result = await sender.send(message);
    recordAuthEmail(purpose, "accepted", performance.now() - started);
    logServer("info", "auth_email_accepted", { templateId: message.template, provider: result.provider });
  } catch (error) {
    recordAuthEmail(purpose, "rejected", performance.now() - started);
    logServer("error", "auth_email_rejected", { templateId: message.template, errorName: error instanceof Error ? error.name : "UnknownError" });
  }
}

export function queueAuthEmail(message: AuthEmailMessage): void {
  const task = () => deliverAuthEmail(message);
  try { after(task); }
  catch { void task(); }
}
