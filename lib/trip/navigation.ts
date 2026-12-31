import type { Coordinates } from "../types";

export function navigationLinks({ latitude, longitude }: Coordinates) {
  const point = `${longitude},${latitude}`;
  return {
    "Яндекс Карты": `https://yandex.ru/maps/?pt=${point}&z=17`,
    "Google Maps": `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,
    "2ГИС": `https://2gis.ru/geo/${point}`,
  };
}
