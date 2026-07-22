import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate } from "k6/metrics";

const searchLatency = new Trend("search_latency", true);
const errors = new Rate("search_errors");
const scenario = __ENV.SCENARIO || "mixed";
export const options = { scenarios: { beta: { executor: "constant-arrival-rate", rate: Number(__ENV.RATE || 10), timeUnit: "1m", duration: __ENV.DURATION || "5m", preAllocatedVUs: 10, maxVUs: 50 } }, thresholds: { http_req_failed: ["rate<0.01"], search_latency: ["p(95)<5000", "p(99)<10000"] } };

function dates() { const first = new Date(Date.now() + 5 * 86400000); const second = new Date(Date.now() + 6 * 86400000); return [first.toISOString().slice(0, 10), second.toISOString().slice(0, 10)]; }
function id(offset) { return `00000000-0000-4000-8000-${String(__VU * 100000 + __ITER + offset).padStart(12, "0")}`; }
export default function searchScenario() {
  const base = __ENV.BASE_URL || "http://127.0.0.1:3000";
  if (scenario === "geocode-burst") {
    const result = http.get(`${base}/api/geocode?q=London`); errors.add(!check(result, { "geocode accepted or limited": (r) => [200, 429].includes(r.status) })); return;
  }
  const payload = { searchId: id(0), anonymousSessionId: id(1), origin: { latitude: 51.5074, longitude: -0.1278 }, originName: "Synthetic London", radiusKm: scenario === "max" ? 350 : 150, maxTravelMinutes: 240, transport: "any", dates: dates(), activity: "nature", weatherPreferences: { minimumTemperature: 10, maximumRainProbability: 60, maximumWindSpeed: 40 } };
  const result = http.post(`${base}/api/search`, JSON.stringify(payload), { headers: { "Content-Type": "application/json" } });
  searchLatency.add(result.timings.duration); errors.add(!check(result, { "search succeeds": (r) => r.status === 200 })); sleep(0.2);
}
