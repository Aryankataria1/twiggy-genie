import { beforeAll, describe, expect, it } from "vitest";
import { searchRestaurants } from "@/lib/commerce/catalog";
import { buildContext } from "@/lib/commerce/context";
import { createUser } from "@/lib/commerce/users";
import { getDb } from "@/lib/db";
import { CITIES } from "@/lib/domain/geo";
import { conditionFor, hintFor, weatherFor, WEATHER_SUGGESTIONS } from "@/lib/weather";

beforeAll(async () => {
  await getDb();
});

describe("weather conditions", () => {
  it("maps weather codes and temperatures", () => {
    expect(conditionFor(24, 63)).toBe("rain");
    expect(conditionFor(35, 0)).toBe("hot");
    expect(conditionFor(14, 1)).toBe("cold");
    expect(conditionFor(26, 2)).toBe("pleasant");
    expect(hintFor("Pune", 22.6, 81).headline).toBe("Raining in Pune · 23°");
  });

  it("reads Open-Meteo and falls back to null when it fails", async () => {
    const ok = (async () => new Response(JSON.stringify({ current: { temperature_2m: 33.2, weather_code: 0, is_day: 1 } }))) as unknown as typeof fetch;
    expect((await weatherFor("Chennai", ok))?.condition).toBe("hot");
    const down = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await weatherFor("Delhi", down)).toBeNull();
    expect(await weatherFor("Atlantis", ok)).toBeNull();
  });
});

// A weather tip that leads to "nothing found" would be worse than none.
describe.each(CITIES)("weather suggestions in %s", (city) => {
  it.each(Object.entries(WEATHER_SUGGESTIONS))("%s", async (_c, s) => {
    const ctx = buildContext(await createUser({ profile: { city, diet: "veg" }, isEval: true }), "eval");
    const res = await searchRestaurants(ctx, s.search);
    expect(res.restaurants.length).toBeGreaterThan(0);
  });
});
