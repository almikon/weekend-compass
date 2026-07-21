import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { getDatabase } from "./storage/client";
import { authAccounts, authSessions, authVerifications, users } from "./storage/schema";

const DAY = 60 * 60 * 24;

export function isAuthConfigured(): boolean {
  return Boolean(
    process.env.DATABASE_URL &&
    process.env.BETTER_AUTH_SECRET &&
    process.env.GITHUB_CLIENT_ID &&
    process.env.GITHUB_CLIENT_SECRET,
  );
}

function trustedOrigins(): string[] {
  const origins = [process.env.BETTER_AUTH_URL, process.env.NEXT_PUBLIC_APP_URL]
    .filter((value): value is string => Boolean(value))
    .map((value) => new URL(value).origin);
  if (process.env.NODE_ENV !== "production") origins.push("http://localhost:3000");
  return [...new Set(origins)];
}

function createAuth() {
  if (!isAuthConfigured()) throw new Error("Authentication is not configured");
  return betterAuth({
    appName: "Weekend Compass",
    baseURL: process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL,
    secret: process.env.BETTER_AUTH_SECRET!,
    database: drizzleAdapter(getDatabase(), {
      provider: "pg",
      schema: { user: users, session: authSessions, account: authAccounts, verification: authVerifications },
      transaction: true,
    }),
    socialProviders: {
      github: {
        clientId: process.env.GITHUB_CLIENT_ID!,
        clientSecret: process.env.GITHUB_CLIENT_SECRET!,
        scope: ["read:user", "user:email"],
      },
    },
    session: {
      expiresIn: 7 * DAY,
      updateAge: DAY,
      cookieCache: { enabled: false },
    },
    rateLimit: { enabled: true, window: 60, max: 60, storage: "memory" },
    trustedOrigins: trustedOrigins(),
    advanced: {
      cookiePrefix: "weekend-compass",
      useSecureCookies: process.env.NODE_ENV === "production",
      disableIpTracking: true,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" },
    },
    databaseHooks: {
      session: {
        create: { before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }) },
      },
    },
  });
}

export type AppAuth = ReturnType<typeof createAuth>;

const globalStore = globalThis as typeof globalThis & { __weekendCompassAuth?: AppAuth };

export function getAuth(): AppAuth {
  return globalStore.__weekendCompassAuth ??= createAuth();
}

export async function getOptionalSession(request: Request) {
  if (!isAuthConfigured()) return null;
  try {
    return await getAuth().api.getSession({ headers: request.headers });
  } catch {
    return null;
  }
}
