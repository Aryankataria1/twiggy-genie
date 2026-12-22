import { ProfileInput, publicProfile, updateProfile } from "@/lib/commerce/users";
import { json, readJson, withUser } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withUser(async (_req, user) => json({ ok: true, user: publicProfile(user) }));

/** Profile edits (address, diet, allergens, budget) only happen here, never through an agent tool. */
export const PUT = withUser(async (req, user) => {
  const parsed = ProfileInput.safeParse(await readJson(req));
  if (!parsed.success)
    return json({ ok: false, error: { code: "BAD_INPUT", message: parsed.error.issues.map((i) => i.message).join("; ") } }, { status: 400 });
  const updated = await updateProfile(user, parsed.data);
  return json({ ok: true, user: publicProfile(updated) });
});
