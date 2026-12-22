import { clearSessionCookie, revokeToken, sessionTokenFrom } from "@/lib/auth";
import { json } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const token = sessionTokenFrom(req);
  if (token) await revokeToken(token);
  return json({ ok: true }, { headers: { "set-cookie": clearSessionCookie() } });
}
