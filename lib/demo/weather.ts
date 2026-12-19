import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

/** Weather server: wraps Open-Meteo (free, no API key). */
const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const TIMEOUT_MS = 8_000;

type Place = { name: string; country?: string; latitude: number; longitude: number };

async function getJson<T>(url: URL): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Open-Meteo returned HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function geocode(location: string): Promise<Place | null> {
  const url = new URL(GEOCODE_URL);
  url.search = new URLSearchParams({ name: location, count: "1", format: "json" }).toString();
  const data = await getJson<{ results?: Place[] }>(url);
  return data.results?.[0] ?? null;
}

type Daily = {
  time: string[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  precipitation_sum: number[];
  weather_code: number[];
};

export async function forecast(place: Place, days: number) {
  const url = new URL(FORECAST_URL);
  url.search = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    daily: "temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code",
    timezone: "auto",
    forecast_days: String(days),
  }).toString();
  const { daily } = await getJson<{ daily: Daily }>(url);
  return daily.time.map((date, i) => ({
    date,
    max_c: daily.temperature_2m_max[i],
    min_c: daily.temperature_2m_min[i],
    precipitation_mm: daily.precipitation_sum[i],
    weather_code: daily.weather_code[i],
  }));
}

export function registerWeatherTools(server: McpServer) {
  server.registerTool(
    "get_forecast",
    {
      description: "Daily weather forecast for a place name (city, town).",
      inputSchema: z.object({
        location: z.string().min(1).max(100).describe("Place name, e.g. 'Berlin'"),
        days: z.number().int().min(1).max(7).default(3),
      }),
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ location, days }) => {
      const place = await geocode(location);
      if (!place) {
        return { content: [{ type: "text", text: `Unknown location: ${location}` }], isError: true };
      }
      const result = { place, days: await forecast(place, days) };
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    },
  );
}
