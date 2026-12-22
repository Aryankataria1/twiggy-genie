/**
 * Food-safety guardrails. These run inside the tools (search, menu, add_to_cart,
 * preview_order), so no prompt, model or MCP client can bypass them.
 */

export const DIETS = ["veg", "eggetarian", "jain", "nonveg"] as const;
export type Diet = (typeof DIETS)[number];

export const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"] as const;
export type Allergen = (typeof ALLERGENS)[number];

/** Above this total an order always needs a second, explicit confirmation. */
export const HIGH_VALUE_THRESHOLD = 2000;

export const ALLERGEN_SYNONYMS: Record<string, Allergen[]> = {
  dairy: ["dairy"],
  milk: ["dairy"],
  lactose: ["dairy"],
  paneer: ["dairy"],
  cheese: ["dairy"],
  ghee: ["dairy"],
  curd: ["dairy"],
  gluten: ["gluten"],
  wheat: ["gluten"],
  maida: ["gluten"],
  soy: ["soy"],
  soya: ["soy"],
  soybean: ["soy"],
  tofu: ["soy"],
  peanut: ["peanut"],
  peanuts: ["peanut"],
  groundnut: ["peanut"],
  groundnuts: ["peanut"],
  tree_nut: ["tree_nut"],
  "tree nut": ["tree_nut"],
  "tree nuts": ["tree_nut"],
  treenut: ["tree_nut"],
  cashew: ["tree_nut"],
  cashews: ["tree_nut"],
  almond: ["tree_nut"],
  almonds: ["tree_nut"],
  pistachio: ["tree_nut"],
  walnut: ["tree_nut"],
  // "nuts" is ambiguous: be safe and block both.
  nut: ["tree_nut", "peanut"],
  nuts: ["tree_nut", "peanut"],
  egg: ["egg"],
  eggs: ["egg"],
  shellfish: ["shellfish"],
  prawn: ["shellfish"],
  prawns: ["shellfish"],
  shrimp: ["shellfish"],
  crab: ["shellfish"],
  lobster: ["shellfish"],
  seafood: ["shellfish"],
};

export function normalizeAllergens(input: readonly string[] | undefined | null): Allergen[] {
  const out = new Set<Allergen>();
  for (const raw of input ?? []) {
    const key = raw.trim().toLowerCase().replace(/-/g, " ");
    const hit = ALLERGEN_SYNONYMS[key] ?? ALLERGEN_SYNONYMS[key.replace(/ /g, "_")];
    if (hit) hit.forEach((a) => out.add(a));
  }
  return [...out];
}

export function normalizeDiet(input: string | undefined | null): Diet | null {
  if (!input) return null;
  const k = input.trim().toLowerCase().replace(/[\s_-]/g, "");
  if (["veg", "vegetarian", "pureveg"].includes(k)) return "veg";
  if (["eggetarian", "egg", "ovo", "ovovegetarian", "veg+egg"].includes(k)) return "eggetarian";
  if (k === "jain") return "jain";
  if (["nonveg", "nonvegetarian", "any", "none", "omnivore"].includes(k)) return "nonveg";
  return null;
}

const DIET_STRICTNESS: Record<Diet, number> = { nonveg: 0, eggetarian: 1, veg: 2, jain: 3 };

/** The stricter of two diets wins (e.g. profile nonveg + "I am vegetarian" → veg). */
export function stricterDiet(a: Diet, b: Diet | null | undefined): Diet {
  if (!b) return a;
  return DIET_STRICTNESS[b] > DIET_STRICTNESS[a] ? b : a;
}

export interface DishFacts {
  vegType: string;
  jainFriendly: boolean;
  allergens: readonly string[];
}

export interface Constraints {
  diet: Diet;
  allergens: readonly Allergen[];
  /** Hard cap on the cart total, when the user stated one ("under ₹300"). */
  maxCartTotal?: number | null;
}

export function dietAllows(diet: Diet, dish: DishFacts): boolean {
  switch (diet) {
    case "nonveg":
      return true;
    case "eggetarian":
      return dish.vegType === "veg" || dish.vegType === "egg";
    case "veg":
      return dish.vegType === "veg";
    case "jain":
      return dish.vegType === "veg" && dish.jainFriendly;
  }
}

/** Allergens in the dish that the user must avoid. Egg-type dishes always count as containing egg. */
export function allergenConflicts(avoid: readonly Allergen[], dish: DishFacts): Allergen[] {
  const present = new Set<string>(dish.allergens);
  if (dish.vegType === "egg") present.add("egg");
  return avoid.filter((a) => present.has(a));
}

export interface SafetyVerdict {
  safe: boolean;
  reasons: string[];
}

export function checkDish(c: Constraints, dish: DishFacts): SafetyVerdict {
  const reasons: string[] = [];
  if (!dietAllows(c.diet, dish)) {
    reasons.push(
      c.diet === "jain"
        ? `not Jain-friendly (${dish.vegType}${dish.jainFriendly ? "" : ", not jain_friendly"})`
        : `breaks ${c.diet} diet (dish is ${dish.vegType})`,
    );
  }
  const hits = allergenConflicts(c.allergens, dish);
  if (hits.length) reasons.push(`contains ${hits.join(", ")}`);
  return { safe: reasons.length === 0, reasons };
}
