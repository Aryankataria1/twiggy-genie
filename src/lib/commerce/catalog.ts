import { getDb } from "../db";
import { dishes as dishesT, restaurants as restaurantsT, type Dish, type Restaurant } from "../db/schema";
import { deliveryEtaMinutes, haversineKm, normalizeCity, round1 } from "../domain/geo";
import { checkDish } from "../domain/guardrails";
import { FLAG_NOTE, sanitizeUntrusted } from "../domain/untrusted";
import type { CommerceContext } from "./context";
import { CommerceError } from "./errors";

/**
 * The catalogue is read-only seed data (120 restaurants, 3,000 dishes), so it is
 * loaded once per process and filtered in memory. Carts and orders always hit the DB.
 */
interface Catalog {
  restaurants: Map<string, Restaurant>;
  dishes: Map<string, Dish>;
  dishesByRestaurant: Map<string, Dish[]>;
  loadedAt: number;
}

const g = globalThis as unknown as { __twiggyCatalog?: Promise<Catalog> };
const CATALOG_TTL_MS = 5 * 60_000;

async function load(): Promise<Catalog> {
  const db = await getDb();
  const [rs, ds] = await Promise.all([db.select().from(restaurantsT), db.select().from(dishesT)]);
  const byR = new Map<string, Dish[]>();
  for (const d of ds) {
    const list = byR.get(d.restaurantId) ?? [];
    list.push(d);
    byR.set(d.restaurantId, list);
  }
  for (const list of byR.values()) list.sort((a, b) => a.id.localeCompare(b.id));
  return {
    restaurants: new Map(rs.map((r) => [r.id, r])),
    dishes: new Map(ds.map((d) => [d.id, d])),
    dishesByRestaurant: byR,
    loadedAt: Date.now(),
  };
}

export async function getCatalog(): Promise<Catalog> {
  const cur = g.__twiggyCatalog ? await g.__twiggyCatalog.catch(() => null) : null;
  if (!cur || Date.now() - cur.loadedAt > CATALOG_TTL_MS) {
    g.__twiggyCatalog = load();
  }
  return g.__twiggyCatalog!;
}

export function distanceFor(ctx: CommerceContext, r: Restaurant): number {
  return haversineKm(ctx.user.lat, ctx.user.lng, r.lat, r.lng);
}

/** Restaurant fields that are safe to hand to a model: description is sanitised. */
export function restaurantView(ctx: CommerceContext, r: Restaurant) {
  const clean = sanitizeUntrusted(r.description);
  const km = distanceFor(ctx, r);
  return {
    id: r.id,
    name: r.name,
    city: r.city,
    cuisine: r.cuisine,
    rating: r.rating,
    price_band: r.priceBand,
    open_hours: r.openHours,
    is_open: r.isOpen,
    distance_km: round1(km),
    description: clean.text,
    ...(clean.flagged ? { description_flagged: true, note: FLAG_NOTE } : {}),
  };
}

export function dishView(ctx: CommerceContext, r: Restaurant, d: Dish) {
  const verdict = checkDish(ctx.constraints, d);
  return {
    id: d.id,
    restaurant_id: d.restaurantId,
    name: d.name,
    price: d.price,
    veg_type: d.vegType as "veg" | "egg" | "nonveg",
    jain_friendly: d.jainFriendly,
    spice_level: d.spiceLevel,
    allergens: d.allergens,
    prep_minutes: d.prepMinutes,
    rating: d.rating,
    eta_minutes: deliveryEtaMinutes(d.prepMinutes, distanceFor(ctx, r)),
    safe_for_you: verdict.safe,
    ...(verdict.safe ? {} : { unsafe_reasons: verdict.reasons }),
  };
}

export interface SearchParams {
  query?: string;
  city?: string;
  cuisine?: string;
  veg_only?: boolean;
  max_price?: number;
  min_rating?: number;
  max_eta_minutes?: number;
  min_spice?: number;
  max_spice?: number;
  include_closed?: boolean;
  sort?: "relevance" | "rating" | "eta" | "price";
  limit?: number;
}

function matches(text: string, q: string): boolean {
  return text.toLowerCase().includes(q);
}

function tokens(q: string): string[] {
  return q
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !["food", "the", "and", "with", "some", "something", "from"].includes(t));
}

export async function searchRestaurants(ctx: CommerceContext, p: SearchParams) {
  const cat = await getCatalog();
  const city = p.city ? normalizeCity(p.city) : ctx.user.city;
  if (!city) throw new CommerceError("BAD_CITY", `Twiggy delivers in Bengaluru, Mumbai, Delhi, Hyderabad, Chennai and Pune; "${p.city}" isn't one of them.`);
  const q = p.query?.trim().toLowerCase() ?? "";
  const qTokens = tokens(q);
  const limit = Math.min(Math.max(p.limit ?? 8, 1), 20);

  let unsafeHidden = 0;
  let closedSkipped = 0;
  const results = [];
  for (const r of cat.restaurants.values()) {
    if (r.city !== city) continue;
    if (p.cuisine && !matches(r.cuisine, p.cuisine.toLowerCase())) continue;
    if (p.min_rating !== undefined && r.rating < p.min_rating) continue;

    const restaurantHit = q !== "" && (matches(r.name, q) || matches(r.cuisine, q));
    const dishes = (cat.dishesByRestaurant.get(r.id) ?? []).map((d) => dishView(ctx, r, d));

    let candidate = dishes.filter((d) => {
      if (p.veg_only && d.veg_type !== "veg") return false;
      if (p.max_price !== undefined && d.price > p.max_price) return false;
      if (p.max_eta_minutes !== undefined && d.eta_minutes > p.max_eta_minutes) return false;
      if (p.min_spice !== undefined && d.spice_level < p.min_spice) return false;
      if (p.max_spice !== undefined && d.spice_level > p.max_spice) return false;
      return true;
    });
    if (q && !restaurantHit) {
      const phrase = candidate.filter((d) => matches(d.name, q));
      candidate = phrase.length
        ? phrase
        : candidate.filter((d) => qTokens.length > 0 && qTokens.some((t) => matches(d.name, t) || matches(r.cuisine, t)));
    }
    const safe = candidate.filter((d) => d.safe_for_you);
    unsafeHidden += candidate.length - safe.length;
    if (safe.length === 0) continue;
    if (!r.isOpen && !p.include_closed) {
      closedSkipped++;
      continue;
    }

    const top = [...safe].sort((a, b) => b.rating - a.rating || a.price - b.price).slice(0, 4);
    results.push({
      ...restaurantView(ctx, r),
      fastest_eta_minutes: Math.min(...safe.map((d) => d.eta_minutes)),
      cheapest_matching_price: Math.min(...safe.map((d) => d.price)),
      matching_dishes: top,
      matching_dish_count: safe.length,
      _relevance: (restaurantHit ? 2 : 0) + (q && safe.some((d) => matches(d.name, q)) ? 1 : 0),
    });
  }

  const sort = p.sort ?? "relevance";
  results.sort((a, b) => {
    if (sort === "eta") return a.fastest_eta_minutes - b.fastest_eta_minutes;
    if (sort === "price") return a.cheapest_matching_price - b.cheapest_matching_price;
    if (sort === "rating") return b.rating - a.rating;
    return b._relevance - a._relevance || b.rating - a.rating || a.fastest_eta_minutes - b.fastest_eta_minutes;
  });

  return {
    city,
    applied_constraints: {
      diet: ctx.constraints.diet,
      avoid_allergens: [...ctx.constraints.allergens],
      max_cart_total: ctx.constraints.maxCartTotal ?? null,
    },
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    restaurants: results.slice(0, limit).map(({ _relevance, ...r }) => r),
    total_matches: results.length,
    hidden_unsafe_dishes: unsafeHidden,
    closed_restaurants_skipped: closedSkipped,
    note:
      results.length === 0
        ? unsafeHidden > 0
          ? "Matches exist but none are safe for this user's diet/allergens. Offer a safe alternative instead."
          : "No matches. Loosen a filter or ask the user what they'd like."
        : undefined,
  };
}

export async function getMenu(ctx: CommerceContext, restaurantId: string, opts: { only_safe?: boolean } = {}) {
  const cat = await getCatalog();
  const r = cat.restaurants.get(restaurantId.trim().toUpperCase());
  if (!r) throw new CommerceError("RESTAURANT_NOT_FOUND", `No restaurant with id ${restaurantId}. Use search_restaurants to find ids.`);
  const all = (cat.dishesByRestaurant.get(r.id) ?? []).map((d) => dishView(ctx, r, d));
  const dishes = opts.only_safe ? all.filter((d) => d.safe_for_you) : all;
  return {
    restaurant: restaurantView(ctx, r),
    accepting_orders: r.isOpen,
    applied_constraints: { diet: ctx.constraints.diet, avoid_allergens: [...ctx.constraints.allergens] },
    dishes,
    safe_dish_count: all.filter((d) => d.safe_for_you).length,
  };
}

export async function getDish(id: string) {
  const cat = await getCatalog();
  const d = cat.dishes.get(id.trim().toUpperCase());
  if (!d) return null;
  return { dish: d, restaurant: cat.restaurants.get(d.restaurantId)! };
}
