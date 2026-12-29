import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

it.each([
  ["smoke", "SMOKE_BASE_URL is required"],
  ["backup-restore-drill", "Dedicated BACKUP_SOURCE_DATABASE_URL"],
])("runs %s through tsx and rejects missing configuration", (script, message) => {
  const result = spawnSync(process.execPath, ["--import", "tsx", `scripts/${script}.ts`], {
    encoding: "utf8",
    env: { ...process.env, SMOKE_BASE_URL: "", BACKUP_SOURCE_DATABASE_URL: "", RESTORE_TEST_DATABASE_URL: "" },
    timeout: 15_000,
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(message);
});
