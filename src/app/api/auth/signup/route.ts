import { z } from "zod";
import { hashPassword, issueToken, sessionCookie } from "@/lib/auth";
import { createUser, findUserByEmail, ProfileInput, publicProfile } from "@/lib/commerce/users";
import { errorResponse, json, readJson } from "@/lib/http";

export const runtime = "nodejs";

const Body = ProfileInput.extend({
  email: z.email(),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export async function POST(req: Request) {
  try {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success)
      return json({ ok: false, error: { code: "BAD_INPUT", message: parsed.error.issues.map((i) => i.message).join("; ") } }, { status: 400 });
    const { email, password, ...profile } = parsed.data;
    if (await findUserByEmail(email))
      return json({ ok: false, error: { code: "EMAIL_TAKEN", message: "An account with this email already exists." } }, { status: 409 });
    const user = await createUser({ email, passwordHash: await hashPassword(password), profile });
    const token = await issueToken(user.id, "session");
    return json({ ok: true, user: publicProfile(user) }, { headers: { "set-cookie": sessionCookie(token) } });
  } catch (e) {
    return errorResponse(e);
  }
}
