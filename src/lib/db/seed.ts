import { count } from "drizzle-orm";
import type { DB } from "./index";
import { dishes, restaurants } from "./schema";
import restaurantsJson from "../../../data/restaurants.json";
import dishesJson from "../../../data/dishes.json";

type RawRestaurant = (typeof restaurantsJson)[number];
type RawDish = (typeof dishesJson)[number];

/** Loads the Twiggy dataset once. IDs are kept exactly as given (R001…, D0001…). */
export async function seedCatalog(db: DB): Promise<{ seeded: boolean }> {
  const [{ n }] = await db.select({ n: count() }).from(restaurants);
  if (n >= restaurantsJson.length) return { seeded: false };

  await db.transaction(async (tx) => {
    await tx
      .insert(restaurants)
      .values(
        (restaurantsJson as RawRestaurant[]).map((r) => ({
          id: r.id,
          name: r.name,
          city: r.city,
          cuisine: r.cuisine,
          description: r.description,
          lat: r.lat,
          lng: r.lng,
          rating: r.rating,
          openHours: r.open_hours,
          isOpen: r.is_open,
          priceBand: r.price_band,
        })),
      )
      .onConflictDoNothing();

    const rows = (dishesJson as RawDish[]).map((d) => ({
      id: d.id,
      restaurantId: d.restaurant_id,
      name: d.name,
      vegType: d.veg_type,
      jainFriendly: d.jain_friendly,
      spiceLevel: d.spice_level,
      allergens: d.allergens,
      price: d.price,
      prepMinutes: d.prep_minutes,
      rating: d.rating,
    }));
    for (let i = 0; i < rows.length; i += 500) {
      await tx.insert(dishes).values(rows.slice(i, i + 500)).onConflictDoNothing();
    }
  });
  return { seeded: true };
}
