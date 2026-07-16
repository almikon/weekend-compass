import { describe, expect, it } from "vitest";
import { handleComboboxKey } from "./combobox-controller";

describe("combobox keyboard controller", () => {
  it("moves down and wraps around", () => {
    expect(handleComboboxKey("ArrowDown", -1, 3).activeIndex).toBe(0);
    expect(handleComboboxKey("ArrowDown", 2, 3).activeIndex).toBe(0);
  });

  it("moves up and wraps around", () => {
    expect(handleComboboxKey("ArrowUp", -1, 3).activeIndex).toBe(2);
    expect(handleComboboxKey("ArrowUp", 2, 3).activeIndex).toBe(1);
  });

  it("selects only an active option with Enter", () => {
    expect(handleComboboxKey("Enter", 1, 3)).toMatchObject({ open: false, selectIndex: 1 });
    expect(handleComboboxKey("Enter", -1, 3).selectIndex).toBeNull();
  });

  it("closes on Escape and does not intercept Tab", () => {
    expect(handleComboboxKey("Escape", 1, 3)).toEqual({ activeIndex: -1, open: false, selectIndex: null });
    expect(handleComboboxKey("Tab", 1, 3)).toEqual({ activeIndex: 1, open: true, selectIndex: null });
  });
});
