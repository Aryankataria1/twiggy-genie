import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db";
import { users, type User } from "../db/schema";
import { CITY_CENTRES, normalizeCity } from "../domain/geo";
import { DIETS, normalizeAllergens, normalizeDiet, type Diet } from "../domain/guardrails";

export const ProfileInput = z.object({
  name: z.string().max(80).optional(),
  diet: z.string().optional(),
  allergens: z.array(z.string()).optional(),
  city: z.string().optional(),
  address: z.string().max(300).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  budget: z.number().int().positive().max(100000).nullable().optional(),
});
export type ProfileInput = z.infer<typeof ProfileInput>;

export class ProfileError extends Error {}

function resolveProfile(input: ProfileInput, base?: User) {
  const city = input.city !== undefined ? normalizeCity(input.city) : (base?.city ?? null);
  if (!city) throw new ProfileError(`city must be one of ${Object.keys(CITY_CENTRES).join(", ")}`);
  let diet: Diet = (base?.diet as Diet) ?? "nonveg";
  if (input.diet !== undefined) {
    const d = normalizeDiet(input.diet);
    if (!d) throw new ProfileError(`diet must be one of ${DIETS.join(", ")}`);
    diet = d;
  }
  let allergens = base?.allergens ?? [];
  if (input.allergens !== undefined) {
    // Synonyms map to the dataset's codes (peanuts → peanut, milk → dairy). Unknown ones can't
    // match any dish in the catalogue, so they are dropped rather than rejected.
    allergens = normalizeAllergens(input.allergens);
  }
  const cityChanged = base && base.city !== city;
  const centre = CITY_CENTRES[city];
  return {
    city,
    diet,
    allergens,
    name: input.name ?? base?.name ?? "",
    addressLine: input.address ?? (cityChanged || !base ? `${city} (city centre)` : base.addressLine),
    lat: input.lat ?? (cityChanged || !base ? centre.lat : base.lat),
    lng: input.lng ?? (cityChanged || !base ? centre.lng : base.lng),
    defaultBudget: input.budget === undefined ? (base?.defaultBudget ?? null) : input.budget,
  };
}

export async function createUser(opts: {
  email?: string;
  passwordHash?: string | null;
  profile: ProfileInput;
  isEval?: boolean;
}): Promise<User> {
  const db = await getDb();
  const p = resolveProfile(opts.profile);
  const email = (opts.email ?? `eval-${randomBytes(6).toString("hex")}@eval.twiggy.local`).toLowerCase();
  const [u] = await db
    .insert(users)
    .values({ ...p, email, passwordHash: opts.passwordHash ?? null, isEval: opts.isEval ?? false })
    .returning();
  return u;
}

export async function updateProfile(user: User, input: ProfileInput): Promise<User> {
  const db = await getDb();
  const p = resolveProfile(input, user);
  const [u] = await db.update(users).set(p).where(eq(users.id, user.id)).returning();
  return u;
}

export async function findUserByEmail(email: string): Promise<User | null> {
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
  return u ?? null;
}

export function publicProfile(u: User) {
  return {
    id: u.id,
    email: u.isEval ? null : u.email,
    name: u.name,
    diet: u.diet as Diet,
    allergens: u.allergens,
    city: u.city,
    address: u.addressLine,
    lat: u.lat,
    lng: u.lng,
    budget: u.defaultBudget,
  };
}
