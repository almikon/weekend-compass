import { describe, expect, it } from "vitest";
import { safeAuthRedirect } from "./auth-redirect";

describe("safeAuthRedirect", () => {
  it("keeps local application paths", () => {
    expect(safeAuthRedirect("/saved?from=auth#history")).toBe("/saved?from=auth#history");
  });

  it.each([undefined, "", "https://evil.example", "//evil.example", "javascript:alert(1)"])("rejects unsafe redirect %s", (value) => {
    expect(safeAuthRedirect(value)).toBe("/");
  });
});
