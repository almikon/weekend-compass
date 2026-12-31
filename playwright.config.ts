import { defineConfig, devices } from "@playwright/test";
import { createHash } from "node:crypto";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
    serviceWorkers: "block",
  },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_APP_URL: "http://127.0.0.1:3100",
      PILOT_METRICS_ENABLED: "true",
      PILOT_METRICS_SECRET: "playwright-only-metrics-secret-for-tests",
      TRIP_INVITATIONS: [
        `${createHash("sha256").update("playwright-only".repeat(3)).digest("hex")}@2099-01-01T00:00:00Z`,
        `${createHash("sha256").update("expired-test".repeat(3)).digest("hex")}@2020-01-01T00:00:00Z`,
      ].join(","),
      DATABASE_URL: "postgresql://test:test@127.0.0.1:5432/weekend_compass_e2e",
      BETTER_AUTH_SECRET: "test-only-better-auth-secret-32-bytes",
      GOOGLE_CLIENT_ID: "test-google-client-id",
      GOOGLE_CLIENT_SECRET: "test-google-client-secret",
    },
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-320", use: { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true } },
    { name: "mobile-modern", use: { ...devices["Pixel 7"] } },
  ],
});
