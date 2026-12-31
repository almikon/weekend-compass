import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AuthPanel } from "./AuthPanel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe("AuthPanel", () => {
  it("renders Google and an accessible email sign-in form", () => {
    const html = renderToStaticMarkup(<AuthPanel authConfigured googleConfigured passkeyEnabled initialMode="signin" next="/saved" oauthError={false}/>);
    expect(html).toContain("Продолжить с Google");
    expect(html).toContain('type="email"');
    expect(html).toContain('autoComplete="current-password"');
    expect(html).toContain('role="tablist"');
    expect(html).toContain("Забыли пароль?");
    expect(html).toContain('name="rememberMe"');
    expect(html).toContain('aria-busy="false"');
    expect(html).toContain("Войти с ключом доступа");
  });

  it("renders registration fields and password constraints", () => {
    const html = renderToStaticMarkup(<AuthPanel authConfigured googleConfigured={false} passkeyEnabled={false} initialMode="signup" next="/" oauthError={false}/>);
    expect(html).toContain('autoComplete="name"');
    expect(html).toContain('autoComplete="new-password"');
    expect(html).toContain('minLength="10"');
    expect(html).toContain("Создать аккаунт");
    expect(html).toContain("Показать");
  });
});
