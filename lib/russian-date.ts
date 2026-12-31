export function displayDate(iso: string) {
  return iso.split("-").reverse().join(".");
}

export function parseDate(value: string) {
  const parts = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(value);
  if (!parts) return "";
  const iso = `${parts[3]}-${parts[2]}-${parts[1]}`;
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso) ? iso : "";
}

export function parseTime(value: string) {
  const parts = /^([01]?\d|2[0-3]):?([0-5]\d)$/.exec(value);
  return parts ? `${parts[1].padStart(2, "0")}:${parts[2]}` : "";
}
