import { issueToken } from "@/lib/auth";
import { json, withUser } from "@/lib/http";

export const runtime = "nodejs";

/** Creates a personal MCP bearer token for Claude Desktop / Cursor / MCP Inspector. Shown once. */
export const POST = withUser(async (req, user) => {
  const token = await issueToken(user.id, "mcp", { label: "mcp-client", ttlDays: 90 });
  const origin = new URL(req.url).origin;
  return json({ ok: true, token, mcp_url: `${origin}/mcp` });
});
