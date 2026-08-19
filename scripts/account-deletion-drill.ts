import { spawnSync } from "node:child_process";
import path from "node:path";

const databaseUrl = process.env.DATABASE_TEST_URL;
if (!databaseUrl || !/_test(?:\?|$)/i.test(databaseUrl)) {
  console.error("DATABASE_TEST_URL must identify an isolated database whose name ends in _test");
  process.exit(2);
}

const vitest = path.join(process.cwd(), "node_modules", "vitest", "vitest.mjs");
const result = spawnSync(process.execPath, [vitest, "run", "lib/storage/repositories.integration.test.ts", "-t", "deletes identity"], { stdio: "inherit", env: process.env });
process.exit(result.status ?? 1);
