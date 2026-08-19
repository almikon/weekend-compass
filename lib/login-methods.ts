export interface LoginMethodRecord { id: string; providerId: string; accountId: string }

export function selectOwnedUnlinkMethod(accounts: LoginMethodRecord[], accountRecordId: string): LoginMethodRecord | null {
  if (accounts.length <= 1) return null;
  return accounts.find((account) => account.id === accountRecordId) ?? null;
}

export function loginMethodError(code: string | undefined): "already-linked" | "different-email" | "last-method" | "provider" {
  if (code === "ACCOUNT_ALREADY_LINKED") return "already-linked";
  if (code === "LINKING_DIFFERENT_EMAILS_NOT_ALLOWED") return "different-email";
  if (code === "FAILED_TO_UNLINK_LAST_ACCOUNT" || code === "LAST_LOGIN_METHOD") return "last-method";
  return "provider";
}
