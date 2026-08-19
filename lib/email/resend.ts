import type { AuthEmailMessage, EmailDeliveryResult, EmailSender, RenderedEmail } from "./contracts";
import { renderResetPassword } from "./templates/reset-password";
import { renderVerifyEmail } from "./templates/verify-email";

function render(message: AuthEmailMessage): RenderedEmail {
  if (message.template === "verify-email" && message.url && message.expiresInSeconds) return renderVerifyEmail(message.url, message.expiresInSeconds);
  if (message.template === "reset-password" && message.url && message.expiresInSeconds) return renderResetPassword(message.url, message.expiresInSeconds);
  if (message.template === "security-notification" && message.title && message.message) {
    return { subject: message.title, text: message.message, html: `<p>${message.message.replace(/[&<>]/g, "")}</p>` };
  }
  throw new Error("Invalid auth email message");
}

export class ResendEmailSender implements EmailSender {
  constructor(private readonly apiKey: string, private readonly from: string) {}

  async send(message: AuthEmailMessage): Promise<EmailDeliveryResult> {
    const content = render(message);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: this.from, to: [message.to], ...content }),
      signal: AbortSignal.timeout(8_000),
    });
    const data = await response.json().catch(() => null) as { id?: string } | null;
    if (!response.ok || !data?.id) throw new Error(`Email provider rejected request (${response.status})`);
    return { provider: "resend", requestId: data.id };
  }
}
