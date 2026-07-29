import { describe, expect, it } from "vitest";
import { getAttractionsPresentation } from "./attractions-presentation";

describe("attractions source labels", () => {
  it("does not present fallback ideas as verified places", () => {
    expect(getAttractionsPresentation("live")).toEqual({
      title: "Что посмотреть",
      note: "Места из открытых картографических источников",
    });
    expect(getAttractionsPresentation("partial").note).toContain("могут быть неполными");
    expect(getAttractionsPresentation("fallback")).toEqual({
      title: "Идеи для поездки",
      note: "Общие идеи — реальные места не проверены",
    });
  });
});
