import { z } from "zod";

export const stages = ["started", "completed", "selected", "used"] as const;
export type Stage = typeof stages[number];
export const pilotEvent = z.strictObject({
  consent: z.literal(true),
  stage: z.enum(stages),
});

export function pilotReport(rows: readonly (readonly Stage[])[]) {
  const started = rows.filter(row => row.includes("started"));
  const counts = stages.map((stage, i) => {
    const count = started.filter(row => stages.slice(0, i + 1).every(item => row.includes(item))).length;
    return { stage, count, denominator: started.length, percent: started.length ? Math.round(count * 100 / started.length) : null };
  });
  return counts;
}
