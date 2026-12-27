import { sessionTokenFrom, userFromToken } from "@/lib/auth";
import { json, readJson } from "@/lib/http";
import { callbackUrl, checkAuthorizeRequest, createGrant, publicOrigin, type AuthorizeParams } from "@/lib/oauth";

export const runtime = "nodejs";

/** The Allow / Cancel tap on /oauth/authorize. Needs the web session itself: no bearer token can approve an app. */
export async function POST(req: Request) {
  const origin = publicOrigin(req.headers, req.url);
  if (req.headers.get("origin") !== origin) return json({ error: "Bad origin" }, { status: 403 });
  const user = await userFromToken(sessionTokenFrom(req), ["session"]);
  if (!user) return json({ error: "Please log in again." }, { status: 401 });

  const body = await readJson<{ params?: AuthorizeParams; allow?: boolean }>(req);
  const r = await checkAuthorizeRequest(body.params ?? {}, origin);
  if (r.kind === "fatal") return json({ error: r.message }, { status: 400 });
  if (r.kind === "reject") return json({ redirect: r.redirectTo });
  if (body.allow !== true)
    return json({ redirect: callbackUrl(r.redirectUri, origin, { error: "access_denied", error_description: "The user said no", state: r.state }) });
  const code = await createGrant(user.id, r);
  return json({ redirect: callbackUrl(r.redirectUri, origin, { code, state: r.state }) });
}
