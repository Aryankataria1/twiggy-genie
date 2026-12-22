import { z } from "zod";
import { issueToken, sessionCookie, verifyPassword } from "@/lib/auth";
import { findUserByEmail, publicProfile } from "@/lib/commerce/users";
import { errorResponse, json, readJson } from "@/lib/http";

export const runtime = "nodejs";

const Body = z.object({ email: z.string(), password: z.string() });

export async function POST(req: Request) {
  try {
    const parsed = Body.safeParse(await readJson(req));
    if (!parsed.success) return json({ ok: false, error: { code: "BAD_INPUT", message: "email and password are required" } }, { status: 400 });
    const user = await findUserByEmail(parsed.data.email);
    // Same message for unknown email and wrong password.
    if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash)))
      return json({ ok: false, error: { code: "BAD_CREDENTIALS", message: "Wrong email or password." } }, { status: 401 });
    const token = await issueToken(user.id, "session");
    return json({ ok: true, user: publicProfile(user) }, { headers: { "set-cookie": sessionCookie(token) } });
  } catch (e) {
    return errorResponse(e);
  }
}
