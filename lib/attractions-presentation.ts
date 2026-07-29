import type { AttractionsStatus } from "./types";

export function getAttractionsPresentation(status: AttractionsStatus) {
  if (status === "fallback") {
    return { title: "Идеи для поездки", note: "Общие идеи — реальные места не проверены" };
  }
  if (status === "partial") {
    return { title: "Что посмотреть", note: "Данные о местах могут быть неполными" };
  }
  return { title: "Что посмотреть", note: "Места из открытых картографических источников" };
}
