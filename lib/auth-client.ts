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
};

export { mapError as mapAuthClientError };
