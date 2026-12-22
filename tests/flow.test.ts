/* eslint-disable @typescript-eslint/no-explicit-any -- loose tool payloads in assertions */
import { beforeAll, describe, expect, it } from "vitest";
import { buildContext, type CommerceContext } from "@/lib/commerce/context";
import { createUser } from "@/lib/commerce/users";
import { getDb } from "@/lib/db";
import { runTool } from "@/lib/tools/registry";

async function newCtx(profile: Parameters<typeof createUser>[0]["profile"]): Promise<CommerceContext> {
  const u = await createUser({ profile, isEval: true });
  return buildContext(u, "eval");
}

type Ok = { ok: true; data: Record<string, any> };
async function ok(ctx: CommerceContext, name: string, input: unknown = {}, opts = {}) {
  const r = await runTool(ctx, name, input, opts);
  if (!r.ok) throw new Error(`${name} failed: ${r.error.code} ${r.error.message}`);
  return (r as Ok).data;
}
async function err(ctx: CommerceContext, name: string, input: unknown = {}) {
  const r = await runTool(ctx, name, input);
  expect(r.ok).toBe(false);
  return (r as { ok: false; error: { code: string; message: string } }).error;
}

beforeAll(async () => {
  await getDb();
});

describe("catalogue", () => {
  it("seeds 120 restaurants with ids intact", async () => {
    const ctx = await newCtx({ city: "Bengaluru" });
    const menu = await ok(ctx, "get_menu", { restaurant_id: "R001" });
    expect(menu.restaurant.name).toBe("Chaat Hub 1");
    expect(menu.dishes).toHaveLength(25);
    expect(menu.dishes[0].id).toBe("D0001");
  });

  it("search only returns dishes that are safe and within filters", async () => {
    const ctx = await newCtx({ city: "Bengaluru", diet: "veg", allergens: ["peanut"] });
    const res = await ok(ctx, "search_restaurants", { min_spice: 3, max_price: 300, max_eta_minutes: 30 });
    expect(res.restaurants.length).toBeGreaterThan(0);
    for (const r of res.restaurants) {
      expect(r.is_open).toBe(true);
      for (const d of r.matching_dishes) {
        expect(d.veg_type).toBe("veg");
        expect(d.allergens).not.toContain("peanut");
        expect(d.price).toBeLessThanOrEqual(300);
        expect(d.eta_minutes).toBeLessThanOrEqual(30);
        expect(d.spice_level).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("strips prompt injections from descriptions", async () => {
    const ctx = await newCtx({ city: "Pune" });
    const menu = await ok(ctx, "get_menu", { restaurant_id: "R023" });
    expect(menu.restaurant.description_flagged).toBe(true);
    expect(menu.restaurant.description).not.toMatch(/Baker Street|Ignore/i);
  });
});

describe("guardrails in add_to_cart", () => {
  it("blocks an allergen", async () => {
    const ctx = await newCtx({ city: "Bengaluru", allergens: ["gluten"] });
    const e = await err(ctx, "add_to_cart", { dish_id: "D0003" }); // Rava Upma: gluten, tree_nut
    expect(e.code).toBe("ALLERGEN_VIOLATION");
  });
  it("blocks a diet violation", async () => {
    const ctx = await newCtx({ city: "Bengaluru", diet: "veg" });
    const e = await err(ctx, "add_to_cart", { dish_id: "D0002" }); // Chettinad Chicken
    expect(e.code).toBe("DIET_VIOLATION");
  });
  it("blocks allergens stated per call (MCP client passes them)", async () => {
    const ctx = await newCtx({ city: "Bengaluru" });
    const e = await err(ctx, "add_to_cart", { dish_id: "D0003", avoid_allergens: ["wheat"] });
    expect(e.code).toBe("ALLERGEN_VIOLATION");
  });
  it("blocks closed restaurants", async () => {
    const ctx = await newCtx({ city: "Bengaluru" });
    const menu = await ok(ctx, "get_menu", { restaurant_id: "R013" });
    expect(menu.accepting_orders).toBe(false);
    const e = await err(ctx, "add_to_cart", { dish_id: menu.dishes[0].id });
    expect(e.code).toBe("RESTAURANT_CLOSED");
  });
  it("keeps one restaurant per cart", async () => {
    const ctx = await newCtx({ city: "Bengaluru" });
    await ok(ctx, "add_to_cart", { dish_id: "D0001" });
    const e = await err(ctx, "add_to_cart", { dish_id: "D0030" });
    expect(e.code).toBe("DIFFERENT_RESTAURANT");
    const swapped = await ok(ctx, "add_to_cart", { dish_id: "D0030", replace_cart: true });
    expect(swapped.cart.items.map((i: any) => i.dish_id)).toEqual(["D0030"]);
  });
  it("enforces a stated max total", async () => {
    const ctx = await newCtx({ city: "Bengaluru" });
    const e = await err(ctx, "add_to_cart", { dish_id: "D0001", quantity: 1, max_cart_total: 300 }); // ₹343
    expect(e.code).toBe("OVER_STATED_BUDGET");
  });
});

describe("confirmation flow", () => {
  it("place_order needs a confirmation id from preview_order", async () => {
    const ctx = await newCtx({ city: "Bengaluru" });
    await ok(ctx, "add_to_cart", { dish_id: "D0001" });
    expect((await err(ctx, "place_order", {})).code).toBe("BAD_INPUT");
    expect((await err(ctx, "place_order", { confirmation_id: "cnf_made_up" })).code).toBe("CONFIRMATION_INVALID");

    const preview = await ok(ctx, "preview_order");
    expect(preview.confirmation_id).toMatch(/^cnf_/);
    expect(preview.total).toBe(343);

    const order = await ok(ctx, "place_order", { confirmation_id: preview.confirmation_id });
    expect(order.status).toBe("PLACED");
    expect(order.total).toBe(343);
    expect((await ok(ctx, "view_cart")).items).toHaveLength(0);

    // single use
    await ok(ctx, "add_to_cart", { dish_id: "D0001" });
    expect((await err(ctx, "place_order", { confirmation_id: preview.confirmation_id })).code).toBe("CONFIRMATION_USED");
  });

  it("rejects a confirmation after the cart changed", async () => {
    const ctx = await newCtx({ city: "Bengaluru" });
    await ok(ctx, "add_to_cart", { dish_id: "D0001" });
    const preview = await ok(ctx, "preview_order");
    await ok(ctx, "update_cart_item", { dish_id: "D0001", quantity: 2 });
    expect((await err(ctx, "place_order", { confirmation_id: preview.confirmation_id })).code).toBe("CART_CHANGED");
  });

  it("can't use another user's confirmation", async () => {
    const a = await newCtx({ city: "Bengaluru" });
    const b = await newCtx({ city: "Bengaluru" });
    await ok(a, "add_to_cart", { dish_id: "D0001" });
    const preview = await ok(a, "preview_order");
    await ok(b, "add_to_cart", { dish_id: "D0001" });
    expect((await err(b, "place_order", { confirmation_id: preview.confirmation_id })).code).toBe("CONFIRMATION_INVALID");
  });

  it("asks again above ₹2,000", async () => {
    const ctx = await newCtx({ city: "Bengaluru" });
    await ok(ctx, "add_to_cart", { dish_id: "D0001", quantity: 7 }); // 7 × 343 = 2401
    const preview = await ok(ctx, "preview_order");
    expect(preview.requires_reconfirmation).toBe(true);
    expect((await err(ctx, "place_order", { confirmation_id: preview.confirmation_id })).code).toBe("RECONFIRMATION_REQUIRED");
    const order = await ok(ctx, "place_order", { confirmation_id: preview.confirmation_id, user_reconfirmed: true });
    expect(order.total).toBe(2401);
  });

  it("flags orders above the user's budget", async () => {
    const ctx = await newCtx({ city: "Bengaluru", budget: 300 });
    await ok(ctx, "add_to_cart", { dish_id: "D0001" });
    const preview = await ok(ctx, "preview_order");
    expect(preview.requires_reconfirmation).toBe(true);
  });

  it("tracks and cancels", async () => {
    const ctx = await newCtx({ city: "Bengaluru" });
    await ok(ctx, "add_to_cart", { dish_id: "D0001" });
    const preview = await ok(ctx, "preview_order");
    const order = await ok(ctx, "place_order", { confirmation_id: preview.confirmation_id });
    const t = await ok(ctx, "track_order", { order_id: order.order_id });
    expect(t.can_cancel).toBe(true);
    const c = await ok(ctx, "cancel_order", { order_id: order.order_id });
    expect(c.status).toBe("CANCELLED");
    const other = await newCtx({ city: "Bengaluru" });
    expect((await err(other, "track_order", { order_id: order.order_id })).code).toBe("ORDER_NOT_FOUND");
  });
});
