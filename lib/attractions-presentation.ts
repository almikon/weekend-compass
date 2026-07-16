import type { AttractionsStatus } from "./types";

export function getAttractionsPresentation(status: AttractionsStatus) {
  if (status === "fallback") {
    return { title: "Идеи для поездки", note: "Общие идеи — реальные места не проверены" };
  }
  if (status === "partial") {
    return { title: "Что посмотреть", note: "Неполные данные OpenTripMap" };
  }
  return { title: "Что посмотреть", note: "Места из OpenTripMap" };
}
