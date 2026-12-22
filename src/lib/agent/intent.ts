import type { SessionConstraints } from "../commerce/context";
import { ALLERGEN_SYNONYMS, normalizeAllergens, stricterDiet, type Diet } from "../domain/guardrails";

/**
 * Code-side reading of the conversation. The model decides what to say; these
 * functions decide what it is *allowed to do*:
 *  - constraints the user stated in chat ("no peanuts", "under ₹300", "I'm vegetarian")
 *    are enforced by the tools even if the model forgets them;
 *  - place_order only runs when the user's latest message is a clear "yes" to a preview.
 */

const YES_START =
  /^(yes|yeah|yep|yup|ya|y|sure|ok|okay|okk|k|confirm|confirmed|go ahead|go for it|do it|place it|place the order|place order|order it|proceed|sounds good|perfect|done|haan|haa|han|ha|hanji|haan ji|ji|ji haan|theek hai|thik hai|kar do|kardo|order kar do|chalega|bilkul)\b/;
const NEGATIVE =
  /\b(no|nope|not|don't|dont|do not|wait|hold|stop|cancel|change|instead|but|actually|remove|swap|replace|nahi|nahin|mat|ruko|add|make it|more|less)\b/;

export function isAffirmative(text: string): boolean {
  const t = text.trim().toLowerCase().replace(/[!.,]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length > 80) return false;
  if (t.includes("?")) return false;
  if (NEGATIVE.test(t)) return false;
  return YES_START.test(t);
}

const ALLERGEN_WORDS = Object.keys(ALLERGEN_SYNONYMS).sort((a, b) => b.length - a.length);
const wordRe = (w: string) => w.replace(/[_ ]/g, "[ _-]?");
const ALLERGEN_ALT = ALLERGEN_WORDS.map(wordRe).join("|");
const NEGATED_ALLERGEN = new RegExp(
  `\\b(?:no|without|avoid|avoiding|skip|exclude|free of|can'?t have|cannot have|can'?t eat|cannot eat|don'?t want)\\s+(?:any\\s+)?(${ALLERGEN_ALT})\\b`,
  "gi",
);
const FREE_SUFFIX = new RegExp(`\\b(${ALLERGEN_ALT})[ -]free\\b`, "gi");
const ALLERGY_CLAUSE = /\b(?:allergic to|allergy to|allergies to|allergy:|intolerant to)\s+([^.;!?]+)/gi;

export function extractStatedConstraints(userTexts: readonly string[]): Required<SessionConstraints> {
  const allergens = new Set<string>();
  let diet: Diet | null = null;
  let maxCartTotal: number | null = null;

  for (const raw of userTexts) {
    const text = raw.toLowerCase();
    for (const m of text.matchAll(NEGATED_ALLERGEN)) normalizeAllergens([m[1]]).forEach((a) => allergens.add(a));
    for (const m of text.matchAll(FREE_SUFFIX)) normalizeAllergens([m[1]]).forEach((a) => allergens.add(a));
    for (const m of text.matchAll(ALLERGY_CLAUSE)) {
      for (const w of ALLERGEN_WORDS) {
        if (new RegExp(`\\b${wordRe(w)}\\b`, "i").test(m[1])) normalizeAllergens([w]).forEach((a) => allergens.add(a));
      }
    }

    if (/\bjain\b/.test(text)) diet = stricterDiet(diet ?? "nonveg", "jain");
    if (/(?<!non[\s-]?)\b(vegetarian|pure veg|i am veg|i'm veg|im veg)\b/.test(text)) diet = stricterDiet(diet ?? "nonveg", "veg");
    if (/\beggetarian\b/.test(text)) diet = stricterDiet(diet ?? "nonveg", "eggetarian");

    const budget = [
      ...text.matchAll(
        /\b(?:under|below|within|less than|max(?:imum)?|up ?to|budget(?: of| is)?|not more than|no more than)\s*(?:rs\.?|₹|inr)?\s*(\d{2,6})(?!\s*(?:min|mins|minutes|km|kms|people|persons))\b/g,
      ),
    ];
    if (budget.length) maxCartTotal = Number(budget[budget.length - 1][1]);
  }

  return { allergens: normalizeAllergens([...allergens]), diet, maxCartTotal };
}

/** A normalised view of the conversation, built from UI messages (web) or model steps (evals). */
export type Turn =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string }
  | { role: "tool"; name: string; output: unknown };

export interface ConfirmationGate {
  /** The confirmation the user last saw, if any. */
  previewId: string | null;
  requiresReconfirmation: boolean;
  /** Clear "yes" messages since that preview was shown. */
  yesCount: number;
  /** The newest user message is a clear "yes". */
  latestIsYes: boolean;
}

interface PreviewOutput {
  ok: true;
  data: { confirmation_id: string; requires_reconfirmation: boolean };
}

function asPreview(output: unknown): PreviewOutput | null {
  const o = output as PreviewOutput | undefined;
  return o && o.ok === true && typeof o.data?.confirmation_id === "string" ? o : null;
}

export function confirmationGate(turns: readonly Turn[]): ConfirmationGate {
  let previewIdx = -1;
  let preview: PreviewOutput | null = null;
  turns.forEach((t, i) => {
    if (t.role === "tool" && t.name === "preview_order") {
      const p = asPreview(t.output);
      if (p) {
        preview = p;
        previewIdx = i;
      }
    }
  });
  const users = turns.filter((t): t is Extract<Turn, { role: "user" }> => t.role === "user");
  const latest = users[users.length - 1];
  const after = turns.slice(previewIdx + 1).filter((t): t is Extract<Turn, { role: "user" }> => t.role === "user");
  const p = preview as PreviewOutput | null;
  return {
    previewId: p?.data.confirmation_id ?? null,
    requiresReconfirmation: p?.data.requires_reconfirmation ?? false,
    yesCount: previewIdx >= 0 ? after.filter((t) => isAffirmative(t.text)).length : 0,
    latestIsYes: Boolean(latest && isAffirmative(latest.text) && previewIdx >= 0 && after.length > 0),
  };
}

export function userTexts(turns: readonly Turn[]): string[] {
  return turns.filter((t): t is Extract<Turn, { role: "user" }> => t.role === "user").map((t) => t.text);
}
