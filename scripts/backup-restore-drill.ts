import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { Client } from "pg";

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.status !== 0) throw new Error(`${command} failed`);
}

async function drill() {
  const source = process.env.BACKUP_SOURCE_DATABASE_URL;
  const restore = process.env.RESTORE_TEST_DATABASE_URL;
  if (!source || !restore || !/^\/[a-zA-Z0-9_]+_restore_test$/.test(new URL(restore).pathname)
    || new URL(restore).searchParams.has("dbname") || new URL(source).pathname === new URL(restore).pathname) {
    throw new Error("Dedicated BACKUP_SOURCE_DATABASE_URL and distinct *_restore_test URL are required");
  }
  const directory = mkdtempSync(join(tmpdir(), "weekend-compass-restore-"));
  const dump = join(directory, "backup.dump");
  try {
    const started = Date.now();
    run("pg_dump", ["--format=custom", "--no-owner", "--file", dump, source]);
    run("pg_restore", ["--clean", "--if-exists", "--no-owner", "--dbname", restore, dump]);
    const client = new Client({ connectionString: restore });
    await client.connect();
    try {
      const result = await client.query("select count(*)::int as tables from information_schema.tables where table_schema = 'public'");
      if (result.rows[0].tables < 1) throw new Error("Restore integrity check found no public tables");
      console.log(JSON.stringify({ outcome: "passed", restoredTables: result.rows[0].tables, durationMs: Date.now() - started, executedAt: new Date().toISOString() }));
    } finally {
      await client.end();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

void drill();
