import { createClient } from "redis";
import { pilotReport, stages, type Stage } from "../lib/trip/metrics";

async function report() {
  if (process.argv.includes("--demo")) {
    return pilotReport([["started"], ["started", "completed"], ["started", "completed", "selected"], [...stages]]);
  }
  if (!process.env.REDIS_URL) throw Error("REDIS_URL required");
  const client = createClient({ url: process.env.REDIS_URL, socket: { reconnectStrategy: false } });
  client.on("error", () => undefined);
  await client.connect();
  try {
    const rows = new Map<string, Stage[]>();
    for await (const keys of client.scanIterator({ MATCH: "wc:pilot:v1:*", COUNT: 100 })) {
      for (const key of keys) {
        const [, , , id, stage] = key.split(":");
        const item = stages.find(s => s === stage);
        if (!item || !/^[a-f0-9]{64}$/.test(id)) continue;
        rows.set(id, [...rows.get(id) ?? [], item]);
      }
    }
    return pilotReport([...rows.values()]);
  } finally { await client.quit(); }
}

report().then(rows => console.table(rows)).catch(() => {
  console.error("Не удалось получить отчёт. Проверьте подключение к Redis.");
  process.exitCode = 1;
});
