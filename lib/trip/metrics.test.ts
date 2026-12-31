import { expect, it } from "vitest";
import { pilotEvent, pilotReport } from "./metrics";

it("accepts only the agreed fields and explicit consent", () => {
  const event = { consent: true, stage: "started" };
  expect(pilotEvent.safeParse(event).success).toBe(true);
  for (const extra of [{ consent: false }, { address: "test" }, { invitation: "test" }, { geometry: [] }, { stage: "travelled" }]) {
    expect(pilotEvent.safeParse({ ...event, ...extra }).success).toBe(false);
  }
});

it("reports consented journeys once per row without inferring visits from clicks", () => {
  expect(pilotReport([["started"], ["completed"], ["started", "completed", "completed"],
    ["started", "completed", "selected"], ["started", "selected", "used", "completed"]])
    .map(r => [r.count, r.denominator, r.percent])).toEqual([[4,4,100],[3,4,75],[2,4,50],[1,4,25]]);
  expect(pilotReport([]).every(r => r.percent === null)).toBe(true);
});
