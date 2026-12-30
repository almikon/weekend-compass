import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

it.each([
  ["--dry-run", "DATABASE_URL is not configured"],
  ["--dryrun", "Unknown option"],
  ["--days=30", "Unknown option"],
  ["--batch-size=0", "Batch size must be"],
  ["--batch-size=10001", "Batch size must be"],
])("checks %s before cleanup under tsx", (flag, message) => {
  const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/retention-cleanup.ts", flag], {
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: "", DATA_RETENTION_BATCH_SIZE: "500" },
    timeout: 15_000,
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(message);
}, 20_000);
