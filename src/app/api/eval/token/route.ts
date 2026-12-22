import { issueToken } from "@/lib/auth";
import { createUser, ProfileInput, publicProfile } from "@/lib/commerce/users";
import { errorResponse, json, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Required contract: POST /api/eval/token with {"diet","allergens","city","budget"}
 * creates a fresh user with that profile and returns {"token"} usable as the MCP bearer token.
 */
export async function POST(req: Request) {
  try {
    const body = await readJson<Record<string, unknown>>(req);
    const parsed = ProfileInput.safeParse(body);
    if (!parsed.success) {
      return json({ ok: false, error: { code: "BAD_PROFILE", message: parsed.error.issues.map((i) => i.message).join("; ") } }, { status: 400 });
    }
    const user = await createUser({ profile: { city: "Bengaluru", ...parsed.data }, isEval: true });
    const token = await issueToken(user.id, "eval", { label: "eval", ttlDays: 7 });
    return json({ token, user_id: user.id, profile: publicProfile(user) });
  } catch (e) {
    return errorResponse(e);
  }
}
