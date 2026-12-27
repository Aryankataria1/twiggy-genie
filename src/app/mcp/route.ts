import { authenticateMcp, bearerFrom } from "@/lib/auth";
import { handleMcpRequest } from "@/lib/mcp/server";
import { publicOrigin, SCOPE } from "@/lib/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The resource_metadata link is what lets an assistant start the sign-in by itself. */
function unauthorized(req: Request) {
  const metadata = `${publicOrigin(req.headers, req.url)}/.well-known/oauth-protected-resource/mcp`;
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Sign in to Twiggy to continue. Assistants that support OAuth do this for you; otherwise create a key in Genie > Connect an assistant." },
      id: null,
    }),
    {
      status: 401,
      headers: {
        "content-type": "application/json",
        "www-authenticate": `Bearer realm="twiggy", ${bearerFrom(req) ? 'error="invalid_token", ' : ""}resource_metadata="${metadata}", scope="${SCOPE}"`,
      },
    },
  );
}

async function handle(req: Request) {
  const user = await authenticateMcp(req);
  if (!user) return unauthorized(req);
  return handleMcpRequest(req, user);
}

export const POST = handle;
export const DELETE = handle;

/** Stateless server: no standalone SSE stream to resume. */
export async function GET(req: Request) {
  const user = await authenticateMcp(req);
  if (!user) return unauthorized(req);
  return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed. POST JSON-RPC to /mcp." }, id: null }), {
    status: 405,
    headers: { "content-type": "application/json", allow: "POST, DELETE" },
  });
}
