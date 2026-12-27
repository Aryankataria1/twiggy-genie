import { beforeAll, describe, expect, it } from "vitest";
import { searchRestaurants } from "@/lib/commerce/catalog";
import { buildContext } from "@/lib/commerce/context";
import { createUser } from "@/lib/commerce/users";
import { getDb } from "@/lib/db";
import { CITIES } from "@/lib/domain/geo";
import { EXAMPLE, SUGGESTIONS } from "@/lib/suggestions";

beforeAll(async () => {
  await getDb();
});

// The starter prompts are the first thing people tap, so none may lead to "I couldn't find any".
describe.each(CITIES)("starter prompts in %s", (city) => {
  it.each([...SUGGESTIONS, EXAMPLE])("$text", async ({ search }) => {
    const ctx = await buildContext(await createUser({ profile: { city, diet: "veg" }, isEval: true }), "eval");
    const res = await searchRestaurants(ctx, search);
    expect(res.restaurants.length).toBeGreaterThan(0);
  });
});
