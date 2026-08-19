import { describe, expect, it } from "vitest";
import { mapAuthClientError } from "./auth-client";

describe("auth client error mapping", () => {
  it("does not expose arbitrary server messages", () => {
    expect(mapAuthClientError({ code: "INVALID_PASSWORD" })).toBe("INVALID_PASSWORD");
    expect(mapAuthClientError({ code: "provider stack: secret" })).toBe("UNKNOWN");
  });
});
