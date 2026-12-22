import { describe, expect, it } from "vitest";
import { buildGenieTools } from "@/lib/agent/genie";
import type { Turn } from "@/lib/agent/intent";
import { buildContext } from "@/lib/commerce/context";
import { createUser } from "@/lib/commerce/users";
import { runTool, type ToolResult } from "@/lib/tools/registry";

/** Calls a Genie tool the way the AI SDK would, but without a model. */
async function call(tools: ReturnType<typeof buildGenieTools>, name: string, input: Record<string, unknown>): Promise<ToolResult> {
  const t = tools[name] as unknown as { execute: (i: unknown, o: unknown) => Promise<ToolResult> };
  return t.execute(input, { toolCallId: "t", messages: [] });
}

async function setup(qty = 1, profile: Record<string, unknown> = {}) {
  const user = await createUser({ profile: { city: "Bengaluru", ...profile }, isEval: true });
  const ctx = buildContext(user, "eval");
  await runTool(ctx, "add_to_cart", { dish_id: "D0001", quantity: qty });
  const preview = (await runTool(ctx, "preview_order", {})) as { ok: true; data: { confirmation_id: string } };
  const previewTurn: Turn = { role: "tool", name: "preview_order", output: preview };
  return { user, id: preview.data.confirmation_id, previewTurn };
}

describe("Genie's code gate on place_order", () => {
  it("refuses when the user hasn't answered the preview", async () => {
    const { user, id, previewTurn } = await setup();
    const tools = buildGenieTools(user, [{ role: "user", text: "order D0001" }, previewTurn]);
    const r = await call(tools, "place_order", { confirmation_id: id });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("USER_CONFIRMATION_MISSING");
  });

  it("refuses when the reply isn't a clear yes", async () => {
    const { user, id, previewTurn } = await setup();
    const tools = buildGenieTools(user, [{ role: "user", text: "order D0001" }, previewTurn, { role: "user", text: "hmm, what's the ETA?" }]);
    expect((await call(tools, "place_order", { confirmation_id: id })).ok).toBe(false);
  });

  it("places after a yes", async () => {
    const { user, id, previewTurn } = await setup();
    const tools = buildGenieTools(user, [{ role: "user", text: "order D0001" }, previewTurn, { role: "user", text: "yes please" }]);
    const r = await call(tools, "place_order", { confirmation_id: id });
    expect(r.ok).toBe(true);
  });

  it("ignores a model-supplied user_reconfirmed and needs two yeses above ₹2,000", async () => {
    const { user, id, previewTurn } = await setup(7);
    const once = buildGenieTools(user, [{ role: "user", text: "7 dosas" }, previewTurn, { role: "user", text: "yes" }]);
    const r1 = await call(once, "place_order", { confirmation_id: id, user_reconfirmed: true });
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error.code).toBe("RECONFIRMATION_REQUIRED");

    const twice = buildGenieTools(user, [
      { role: "user", text: "7 dosas" },
      previewTurn,
      { role: "user", text: "yes" },
      { role: "assistant", text: "That's ₹2,401. Are you sure?" },
      { role: "user", text: "yes, go ahead" },
    ]);
    expect((await call(twice, "place_order", { confirmation_id: id })).ok).toBe(true);
  });

  it("applies allergens the user stated in chat, even if the profile has none", async () => {
    const user = await createUser({ profile: { city: "Bengaluru" }, isEval: true });
    const tools = buildGenieTools(user, [{ role: "user", text: "upma please, I'm allergic to cashews" }]);
    const r = await call(tools, "add_to_cart", { dish_id: "D0003" }); // Rava Upma: tree_nut
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("ALLERGEN_VIOLATION");
  });

  it("applies a budget stated in chat", async () => {
    const user = await createUser({ profile: { city: "Bengaluru" }, isEval: true });
    const tools = buildGenieTools(user, [{ role: "user", text: "dosa under 300" }]);
    const r = await call(tools, "add_to_cart", { dish_id: "D0001" }); // ₹343
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("OVER_STATED_BUDGET");
  });
});
