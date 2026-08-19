import type { RenderedEmail } from "../contracts";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

export function renderResetPassword(url: string, expiresInSeconds: number): RenderedEmail {
  const minutes = Math.max(1, Math.ceil(expiresInSeconds / 60));
  const safeUrl = escapeHtml(url);
  return {
    subject: "Сброс пароля — Weekend Compass",
    text: `Задайте новый пароль: ${url}\n\nСсылка действует ${minutes} мин. Если вы не запрашивали сброс, проигнорируйте письмо.`,
    html: `<p>Вы запросили новый пароль Weekend Compass.</p><p><a href="${safeUrl}">Задать новый пароль</a></p><p>Ссылка действует ${minutes} мин. Если вы не запрашивали сброс, проигнорируйте письмо.</p>`,
  };
}
