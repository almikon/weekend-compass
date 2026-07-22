import { describe, expect, it } from "vitest";
import { CooldownCircuit } from "./circuit-breaker";

describe("cooldown circuit", () => {
  it("does not extend its retry window when callers only observe that it is open", () => {
    let now = 1_000;
    const circuit = new CooldownCircuit(30_000, () => now);
    expect(circuit.trip()).toBe(true);
    now = 20_000;
    expect(circuit.isOpen()).toBe(true);
    now = 31_000;
    expect(circuit.isOpen()).toBe(false);
  });

  it("only marks the first concurrent failure as a newly opened circuit", () => {
    const circuit = new CooldownCircuit(30_000, () => 1_000);
    expect(circuit.trip()).toBe(true);
    expect(circuit.trip()).toBe(false);
  });
});
