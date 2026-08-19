import type { RenderedEmail } from "../contracts";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

export function renderVerifyEmail(url: string, expiresInSeconds: number): RenderedEmail {
  const minutes = Math.max(1, Math.ceil(expiresInSeconds / 60));
  const safeUrl = escapeHtml(url);
  return {
    subject: "Подтвердите почту — Weekend Compass",
    text: `Подтвердите адрес электронной почты: ${url}\n\nСсылка действует ${minutes} мин. Если вы не создавали аккаунт, проигнорируйте письмо.`,
    html: `<p>Подтвердите адрес электронной почты, чтобы завершить регистрацию.</p><p><a href="${safeUrl}">Подтвердить почту</a></p><p>Ссылка действует ${minutes} мин. Если вы не создавали аккаунт, проигнорируйте письмо.</p>`,
  };
}
