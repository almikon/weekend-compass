import { parseArgs } from "node:util";
import { closeDatabase, getDatabase } from "../lib/storage/client";
import { DrizzleRetentionRepository } from "../lib/storage/repositories";

async function main() {
  const { values } = parseArgs({
    options: {
      "dry-run": { type: "boolean", default: false },
      "batch-size": { type: "string" },
    },
  });
  const batchSize = Number(values["batch-size"] ?? process.env.DATA_RETENTION_BATCH_SIZE ?? 500);
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 10_000) {
    throw new Error("Batch size must be an integer from 1 to 10000");
  }

  // Each search already has an expiry assigned when it was written.
  const cutoff = new Date();
  try {
    const result = await new DrizzleRetentionRepository(getDatabase()).cleanup({
      cutoff,
      batchSize,
      dryRun: values["dry-run"],
    });
    process.stdout.write(`${JSON.stringify({ ...result, cutoff, batchSize })}\n`);
  } finally {
    await closeDatabase();
  }
}

void main();
