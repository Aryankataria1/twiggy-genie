import type { User } from "../db/schema";
import {
  normalizeAllergens,
  normalizeDiet,
  stricterDiet,
  type Allergen,
  type Constraints,
  type Diet,
} from "../domain/guardrails";

/** Extra constraints the user stated in conversation (Genie derives these from chat text in code). */
export interface SessionConstraints {
  diet?: Diet | null;
  allergens?: readonly string[];
  maxCartTotal?: number | null;
}

export interface CommerceContext {
  user: User;
  /** Effective constraints: profile ∪ anything stated in the session. Always applied by the tools. */
  constraints: Constraints;
  /** Where the context came from, for logs and the tool trace. */
  channel: "mcp" | "genie" | "rest" | "eval";
}

export function buildContext(
  user: User,
  channel: CommerceContext["channel"],
  session: SessionConstraints = {},
): CommerceContext {
  const allergens = new Set<Allergen>(normalizeAllergens(user.allergens));
  normalizeAllergens(session.allergens ?? []).forEach((a) => allergens.add(a));
  return {
    user,
    channel,
    constraints: {
      diet: stricterDiet(user.diet as Diet, session.diet ?? null),
      allergens: [...allergens],
      maxCartTotal: session.maxCartTotal ?? null,
    },
  };
}

/** Per-call extras an MCP client may pass (e.g. "no peanuts" said in chat). They can only tighten. */
export function tighten(
  ctx: CommerceContext,
  extra: { avoid_allergens?: string[]; diet?: string; max_cart_total?: number } | undefined,
): CommerceContext {
  if (!extra) return ctx;
  const allergens = new Set<Allergen>(ctx.constraints.allergens);
  normalizeAllergens(extra.avoid_allergens ?? []).forEach((a) => allergens.add(a));
  const cap = extra.max_cart_total ?? null;
  const existing = ctx.constraints.maxCartTotal ?? null;
  return {
    ...ctx,
    constraints: {
      diet: stricterDiet(ctx.constraints.diet, normalizeDiet(extra.diet)),
      allergens: [...allergens],
      maxCartTotal: cap !== null && existing !== null ? Math.min(cap, existing) : (cap ?? existing),
    },
  };
}
