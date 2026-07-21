export function historicalDataLabel(generatedAt: string, now = new Date()): string {
  const date = new Date(generatedAt);
  const days = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 86_400_000));
  return days > 0 ? `Исторические данные · ${days} дн. назад` : "Исторические данные · сохранено сегодня";
}
