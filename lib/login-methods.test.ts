import { describe, expect, it } from "vitest";
import { loginMethodError, selectOwnedUnlinkMethod } from "./login-methods";

describe("login methods", () => {
  const credential = { id: "record-password", providerId: "credential", accountId: "internal-owner" };
  const google = { id: "record-google", providerId: "google", accountId: "google-subject" };
  it("selects only a safe owned record and blocks the last method", () => {
    expect(selectOwnedUnlinkMethod([credential], credential.id)).toBeNull();
    expect(selectOwnedUnlinkMethod([credential, google], google.id)).toEqual(google);
    expect(selectOwnedUnlinkMethod([credential, google], "foreign-record")).toBeNull();
  });
  it("maps provider details to bounded UI states", () => {
    expect(loginMethodError("LINKING_DIFFERENT_EMAILS_NOT_ALLOWED")).toBe("different-email");
    expect(loginMethodError("raw provider stack")).toBe("provider");
  });
});
