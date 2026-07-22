import { createServer } from "node:http";

const port = Number(process.env.MOCK_PROVIDER_PORT ?? 4100);
const delay = Number(process.env.MOCK_PROVIDER_DELAY_MS ?? 0);
const dates = Array.from({ length: 16 }, (_, offset) => { const date = new Date(); date.setUTCDate(date.getUTCDate() + offset); return date.toISOString().slice(0, 10); });
const daily = { time: dates, weather_code: dates.map(() => 1), temperature_2m_max: dates.map(() => 23), temperature_2m_min: dates.map(() => 14), precipitation_sum: dates.map(() => 0), precipitation_probability_max: dates.map(() => 10), wind_speed_10m_max: dates.map(() => 8), cloud_cover_mean: dates.map(() => 20) };

createServer(async (request, response) => {
  if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
  response.setHeader("content-type", "application/json");
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
  if (process.env.MOCK_PROVIDER_ERROR === "true") { response.statusCode = 503; response.end('{"error":"controlled"}'); return; }
  if (url.pathname === "/v1/search") response.end(JSON.stringify({ results: [{ id: 1, name: "London", country: "United Kingdom", admin1: "England", latitude: 51.5074, longitude: -0.1278 }] }));
  else if (url.pathname === "/api/interpreter") response.end(JSON.stringify({ elements: Array.from({ length: 12 }, (_, index) => ({ id: index + 1, lat: 51.9 + index / 20, lon: -0.2 + index / 30, tags: { name: `Mock City ${index + 1}`, place: "town", population: "50000" } })) }));
  else if (url.pathname === "/v1/forecast") response.end(JSON.stringify({ timezone: "UTC", utc_offset_seconds: 0, daily }));
  else if (url.pathname.includes("/places/radius")) response.end(JSON.stringify([{ name: "Mock Park", kinds: "natural", dist: 1200 }]));
  else if (url.pathname.includes("/route/v1/")) response.end(JSON.stringify({ code: "Ok", routes: [{ distance: 90000, duration: 5400, geometry: { type: "LineString", coordinates: [[-0.12, 51.5], [0.1, 52.0]] } }] }));
  else { response.statusCode = 404; response.end('{"error":"not found"}'); }
}).listen(port, "127.0.0.1", () => console.log(`Mock providers listening on http://127.0.0.1:${port}`));
