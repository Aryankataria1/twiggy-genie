import { json, readJson, withUser } from "@/lib/http";
import { runTool } from "@/lib/tools/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The web UI's direct ordering (browse → add → checkout) runs the exact same registry tools as
 * MCP and Genie, so every guardrail applies unchanged: diet/allergen/closed checks in
 * add_to_cart, and place_order still needs a confirmation id from preview_order. The checkout
 * dialog is the user's explicit confirmation; above ₹2,000 it asks a second time before sending
 * user_reconfirmed.
 */
const ALLOWED = new Set([
  "add_to_cart",
  "update_cart_item",
  "view_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order",
]);

export const POST = withUser<{ name: string }>(async (req, _user, ctx, { name }) => {
  if (!ALLOWED.has(name)) return json({ ok: false, error: { code: "UNKNOWN_TOOL", message: `No web action ${name}` } }, { status: 404 });
  const input = await readJson<Record<string, unknown>>(req);
  const out = await runTool(ctx, name, input);
  return json(out, { status: out.ok ? 200 : 409 });
});
