import { readJson } from "@/lib/http";
import { OAuthError, oauthJson, preflight, registerClient } from "@/lib/oauth";

export const runtime = "nodejs";
export const OPTIONS = preflight;

/** Dynamic client registration (RFC 7591): an assistant introduces itself. This alone gives it no access. */
export async function POST(req: Request) {
  try {
    return oauthJson(await registerClient(await readJson(req)), 201);
  } catch (e) {
    if (e instanceof OAuthError) return e.toResponse();
    console.error("[oauth/register]", e);
    return oauthJson({ error: "server_error" }, 500);
  }
}
