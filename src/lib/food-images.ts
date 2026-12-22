import images from "@/data/food-images.json";

export interface FoodImage {
  src: string;
  article: string;
  page: string;
  artist: string;
  license: string;
  licenseUrl: string;
}

const IMAGES = images as Record<string, FoodImage & { file: string }>;
const VARIANT = /\s*\((Regular|Large|Small|Half|Full|Combo|Special|Family|Mini|Jumbo)\)\s*$/i;

/** "Masala Dosa (Large)" → "Masala Dosa"; keeps meaningful parentheses like "Veg Thali (Coastal)". */
export function baseDishName(name: string): string {
  let n = name.trim();
  while (VARIANT.test(n)) n = n.replace(VARIANT, "").trim();
  return n;
}

/** A dish photo (Wikimedia Commons, freely licensed), or null for an unknown dish. */
export function dishImage(name: string | undefined | null): FoodImage | null {
  if (!name) return null;
  return IMAGES[baseDishName(name)] ?? null;
}

/** Thumbnail widths Wikimedia actually serves; any other width returns HTTP 400. */
const STEPS = [120, 250, 330, 500, 960, 1280];

/** Wikimedia thumbnail for (at least) this width, snapped to a size it serves. Originals pass through. */
export function sized(src: string, width: number): string {
  const w = STEPS.find((s) => s >= width) ?? STEPS[STEPS.length - 1];
  return src.replace(/\/(\d+)px-/, `/${w}px-`);
}

const CUISINE_FALLBACK: Record<string, string> = {
  "South Indian": "Masala Dosa",
  Chinese: "Veg Hakka Noodles",
  Biryani: "Hyderabadi Chicken Biryani",
  "Street Food": "Pav Bhaji",
  Healthy: "Paneer Tikka Salad",
  Desserts: "Gulab Jamun",
  "North Indian": "Butter Chicken",
  Seafood: "Prawn Curry",
};

/** Cover photo for a restaurant: its best dish if we know it, else its cuisine's signature dish. */
export function restaurantImage(cuisine: string, dishNames: string[] = []): FoodImage | null {
  for (const n of dishNames) {
    const img = dishImage(n);
    if (img) return img;
  }
  return dishImage(CUISINE_FALLBACK[cuisine]);
}

export const CUISINE_EMOJI: Record<string, string> = {
  "South Indian": "🥞",
  Chinese: "🥢",
  Biryani: "🍛",
  "Street Food": "🌯",
  Healthy: "🥗",
  Desserts: "🍮",
  "North Indian": "🍲",
  Seafood: "🦐",
};

export const CUISINES = Object.keys(CUISINE_FALLBACK);

export function allCredits(): (FoodImage & { dishes: string[] })[] {
  const byFile = new Map<string, FoodImage & { dishes: string[] }>();
  for (const [dish, img] of Object.entries(IMAGES)) {
    const cur = byFile.get(img.file) ?? { ...img, dishes: [] };
    cur.dishes.push(dish);
    byFile.set(img.file, cur);
  }
  return [...byFile.values()];
}
