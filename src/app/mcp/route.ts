import { authenticate } from "@/lib/auth";
import { handleMcpRequest } from "@/lib/mcp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function unauthorized() {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Missing or invalid bearer token. See README: POST /api/eval/token or create a token in Genie > Connect an assistant." },
      id: null,
    }),
    {
      status: 401,
      headers: {
        "content-type": "application/json",
        "www-authenticate": 'Bearer realm="twiggy"',
      },
    },
  );
}

async function handle(req: Request) {
  const user = await authenticate(req);
  if (!user) return unauthorized();
  return handleMcpRequest(req, user);
}

export const POST = handle;
export const DELETE = handle;

/** Stateless server: no standalone SSE stream to resume. */
export async function GET(req: Request) {
  const user = await authenticate(req);
  if (!user) return unauthorized();
  return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed. POST JSON-RPC to /mcp." }, id: null }), {
    status: 405,
    headers: { "content-type": "application/json", allow: "POST, DELETE" },
  });
}
