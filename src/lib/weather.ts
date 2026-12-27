import { CITY_CENTRES } from "./domain/geo";
import type { SearchParams } from "./commerce/catalog";

/**
 * Weather-based suggestions (bonus). Current weather for the user's city centre comes from
 * Open-Meteo (free, no key). Only city-centre coordinates are sent, never the user's address.
 * Every suggestion maps to a search that has results in all six cities (tests/weather.test.ts),
 * because the dataset only has vada, rice and paneer dishes everywhere.
 */

export type Condition = "rain" | "hot" | "cold" | "pleasant";

export interface WeatherHint {
  city: string;
  temp_c: number;
  condition: Condition;
  emoji: string;
  headline: string;
  suggestion: { text: string; dish: string; search: SearchParams };
}

const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);

export function conditionFor(tempC: number, weatherCode: number): Condition {
  if (RAIN_CODES.has(weatherCode)) return "rain";
  if (tempC >= 32) return "hot";
  if (tempC <= 18) return "cold";
  return "pleasant";
}

export const WEATHER_SUGGESTIONS: Record<Condition, WeatherHint["suggestion"]> = {
  rain: { text: "Hot, crispy vada for the rain, under ₹300", dish: "Medu Vada", search: { query: "vada", max_price: 300 } },
  hot: { text: "Something light to beat the heat: a rice dish under ₹250", dish: "Lemon Rice", search: { query: "rice", max_price: 250 } },
  cold: { text: "Something hot and spicy to warm up, under ₹300", dish: "Chilli Paneer", search: { min_spice: 3, max_price: 300 } },
  pleasant: { text: "Lovely weather for a paneer dish under ₹300", dish: "Paneer Butter Masala", search: { query: "paneer", max_price: 300 } },
};

export function hintFor(city: string, tempC: number, weatherCode: number, isDay = true): WeatherHint {
  const condition = conditionFor(tempC, weatherCode);
  const t = Math.round(tempC);
  const head: Record<Condition, [string, string]> = {
    rain: ["🌧️", `Raining in ${city} · ${t}°`],
    hot: ["🥵", `Hot in ${city} · ${t}°`],
    cold: ["🧣", `Chilly in ${city} · ${t}°`],
    pleasant: [isDay ? "⛅" : "🌙", `${t}° and pleasant in ${city}`],
  };
  const [emoji, headline] = head[condition];
  return { city, temp_c: t, condition, emoji, headline, suggestion: WEATHER_SUGGESTIONS[condition] };
}

const CACHE_MS = 20 * 60_000;
/** A failed lookup is retried sooner, so one slow call doesn't hide the weather for 20 minutes. */
const FAIL_CACHE_MS = 60_000;
const g = globalThis as unknown as { __twiggyWeather?: Map<string, { at: number; hint: WeatherHint | null }> };

/** Current weather hint for a city, cached for 20 minutes (1 minute after a failure). Null if the service is unavailable. */
export async function weatherFor(city: string, fetchImpl: typeof fetch = fetch): Promise<WeatherHint | null> {
  const centre = CITY_CENTRES[city];
  if (!centre) return null;
  const cache = (g.__twiggyWeather ??= new Map());
  const hit = cache.get(city);
  if (hit && Date.now() - hit.at < (hit.hint ? CACHE_MS : FAIL_CACHE_MS)) return hit.hint;

  let hint: WeatherHint | null = null;
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${centre.lat}&longitude=${centre.lng}` +
      `&current=temperature_2m,weather_code,is_day&timezone=Asia%2FKolkata`;
    const r = await fetchImpl(url, { signal: AbortSignal.timeout(4000), headers: { "user-agent": "TwiggyGenie/1.0" } });
    if (r.ok) {
      const body = (await r.json()) as { current?: { temperature_2m?: number; weather_code?: number; is_day?: number } };
      const c = body.current;
      if (c && typeof c.temperature_2m === "number" && typeof c.weather_code === "number")
        hint = hintFor(city, c.temperature_2m, c.weather_code, c.is_day !== 0);
    }
  } catch {
    hint = null;
  }
  cache.set(city, { at: Date.now(), hint });
  return hint;
}
