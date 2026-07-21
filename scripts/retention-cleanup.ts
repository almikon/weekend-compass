import { closeDatabase, getDatabase } from "../lib/storage/client";
import { DrizzleRetentionRepository } from "../lib/storage/repositories";

const dryRun = process.argv.includes("--dry-run");
const daysArg = process.argv.find((value) => value.startsWith("--days="));
const batchArg = process.argv.find((value) => value.startsWith("--batch-size="));
const days = Number(daysArg?.split("=")[1] ?? process.env.DATA_RETENTION_DAYS ?? 90);
const batchSize = Number(batchArg?.split("=")[1] ?? process.env.DATA_RETENTION_BATCH_SIZE ?? 500);

if (!Number.isInteger(days) || days < 1 || days > 3650) throw new Error("Retention days must be an integer from 1 to 3650");
if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 10_000) throw new Error("Batch size must be an integer from 1 to 10000");

try {
  const result = await new DrizzleRetentionRepository(getDatabase()).cleanup({
    cutoff: new Date(),
    batchSize,
    dryRun,
  });
  process.stdout.write(`${JSON.stringify({ ...result, retentionDays: days, batchSize })}\n`);
} finally {
  await closeDatabase();
}
