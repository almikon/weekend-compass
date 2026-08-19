"use client";

import { createAuthClient } from "better-auth/react";

const client = createAuthClient();

export type AuthUiError = "REAUTH_REQUIRED" | "INVALID_PASSWORD" | "NETWORK" | "UNKNOWN";

function mapError(error: { code?: string; status?: number } | null | undefined): AuthUiError {
  if (error?.code === "REAUTH_REQUIRED" || error?.status === 401) return "REAUTH_REQUIRED";
  if (error?.code === "INVALID_PASSWORD") return "INVALID_PASSWORD";
  return "UNKNOWN";
}

async function result<T>(operation: Promise<{ data: T | null; error: { code?: string; status?: number } | null }>): Promise<T> {
  try {
    const response = await operation;
    if (response.error || response.data === null) throw new Error(mapError(response.error));
    return response.data;
  } catch (error) {
    if (error instanceof Error && ["REAUTH_REQUIRED", "INVALID_PASSWORD", "UNKNOWN"].includes(error.message)) throw error;
    throw new Error("NETWORK");
  }
}

export const authClient = {
  getSession: () => result(client.getSession()),
  changePassword: (input: { currentPassword: string; newPassword: string; revokeOtherSessions: boolean }) => result(client.changePassword(input)),
  listSessions: () => result(client.listSessions()),
  revokeSession: (token: string) => result(client.revokeSession({ token })),
  revokeOtherSessions: () => result(client.revokeOtherSessions()),
  signOut: () => result(client.signOut()),
  listAccounts: async () => {
    const accounts = await result(client.listAccounts());
    return accounts.map((account) => ({ id: account.id, providerId: account.providerId, createdAt: account.createdAt }));
  },
  linkGoogle: () => result(client.linkSocial({ provider: "google", callbackURL: "/profile?linked=google#security", errorCallbackURL: "/profile?linkError=google#security", disableRedirect: true })),
  changeEmail: (newEmail: string) => result(client.changeEmail({ newEmail, callbackURL: "/profile?emailChanged=1#security" })),
  updateName: (name: string) => result(client.updateUser({ name })),
  unlinkAccount: async (accountRecordId: string) => {
    const response = await fetch("/api/account/methods/unlink", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accountRecordId }) });
    const data = await response.json().catch(() => null) as { status?: boolean; code?: string } | null;
    if (!response.ok) throw new Error(data?.code || (response.status === 401 ? "REAUTH_REQUIRED" : "UNKNOWN"));
    return data;
  },
};

export { mapError as mapAuthClientError };
