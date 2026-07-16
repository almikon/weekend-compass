import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SearchForm } from "./SearchForm";
import { SearchStatus } from "./SearchStatus";

describe("critical search accessibility markup", () => {
  it("exposes named controls, combobox state and field relationships", () => {
    const html = renderToStaticMarkup(<SearchForm loading={false} onSubmit={vi.fn()}/>);
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-autocomplete="list"');
    expect(html).toContain('<label for=');
    expect(html).toContain('aria-pressed="true"');
    expect(html).not.toMatch(/<input(?![^>]*(aria-label|aria-labelledby|id=))/);
  });

  it("announces loading, errors and degraded data in live regions", () => {
    expect(renderToStaticMarkup(<SearchStatus phase="loading"/>)).toContain('aria-live="polite"');
    expect(renderToStaticMarkup(<SearchStatus phase="error" error="Ошибка"/>)).toContain('role="alert"');
    expect(renderToStaticMarkup(<SearchStatus phase="partial" warnings={["Неполные данные"]}/>)).toContain('role="status"');
  });
});
