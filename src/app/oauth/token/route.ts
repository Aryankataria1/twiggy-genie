import { handleTokenRequest, OAuthError, oauthJson, preflight, publicOrigin } from "@/lib/oauth";

export const runtime = "nodejs";
export const OPTIONS = preflight;

export async function POST(req: Request) {
  try {
    const form = new URLSearchParams(await req.text());
    return oauthJson(await handleTokenRequest(form, publicOrigin(req.headers, req.url)));
  } catch (e) {
    if (e instanceof OAuthError) return e.toResponse();
    console.error("[oauth/token]", e);
    return oauthJson({ error: "server_error" }, 500);
  }
}
