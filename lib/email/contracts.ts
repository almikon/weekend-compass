export type AuthEmailTemplate = "verify-email" | "reset-password" | "security-notification";

export interface AuthEmailMessage {
  template: AuthEmailTemplate;
  to: string;
  url?: string;
  expiresInSeconds?: number;
  title?: string;
  message?: string;
}

export interface EmailDeliveryResult {
  provider: "resend" | "noop";
  requestId: string;
}

export interface EmailSender {
  send(message: AuthEmailMessage): Promise<EmailDeliveryResult>;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}
