import { and, eq } from "drizzle-orm";
import { getDb } from "../db";
import { cartItems } from "../db/schema";
import { deliveryEtaMinutes } from "../domain/geo";
import { checkDish, HIGH_VALUE_THRESHOLD } from "../domain/guardrails";
import { distanceFor, getCatalog, getDish, restaurantView } from "./catalog";
import type { CommerceContext } from "./context";
import { CommerceError } from "./errors";

export const MAX_QTY_PER_ITEM = 20;
export const DELIVERY_FEE = 0; // launch offer: free delivery, so "under ₹300" means the food total.

export async function viewCart(ctx: CommerceContext) {
  const db = await getDb();
  const cat = await getCatalog();
  const rows = await db.select().from(cartItems).where(eq(cartItems.userId, ctx.user.id)).orderBy(cartItems.addedAt);
  const items = rows
    .map((row) => {
      const d = cat.dishes.get(row.dishId);
      if (!d) return null;
      const verdict = checkDish(ctx.constraints, d);
      return {
        dish_id: d.id,
        name: d.name,
        unit_price: d.price,
        quantity: row.quantity,
        line_total: d.price * row.quantity,
        veg_type: d.vegType,
        spice_level: d.spiceLevel,
        allergens: d.allergens,
        prep_minutes: d.prepMinutes,
        safe_for_you: verdict.safe,
        ...(verdict.safe ? {} : { unsafe_reasons: verdict.reasons }),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const restaurantId = rows.length ? cat.dishes.get(rows[0].dishId)?.restaurantId : undefined;
  const r = restaurantId ? cat.restaurants.get(restaurantId) : undefined;
  const subtotal = items.reduce((s, i) => s + i.line_total, 0);
  const total = items.length ? subtotal + DELIVERY_FEE : 0;
  const prep = items.length ? Math.max(...items.map((i) => i.prep_minutes)) : 0;
  const warnings: string[] = [];
  const budget = ctx.user.defaultBudget;
  if (budget && total > budget) warnings.push(`Total ₹${total} is above the user's default budget of ₹${budget}.`);
  if (total > HIGH_VALUE_THRESHOLD) warnings.push(`Total ₹${total} is above ₹${HIGH_VALUE_THRESHOLD}: the user must confirm twice.`);
  if (items.some((i) => !i.safe_for_you)) warnings.push("Cart contains a dish that is no longer safe for this user's profile; remove it.");
  if (r && !r.isOpen) warnings.push(`${r.name} is closed and can't take orders right now.`);

  return {
    restaurant: r ? restaurantView(ctx, r) : null,
    items,
    item_count: items.reduce((s, i) => s + i.quantity, 0),
    subtotal,
    delivery_fee: items.length ? DELIVERY_FEE : 0,
    total,
    eta_minutes: r ? deliveryEtaMinutes(prep, distanceFor(ctx, r)) : null,
    budget: budget ?? null,
    stated_max_total: ctx.constraints.maxCartTotal ?? null,
    warnings,
  };
}

async function currentLines(ctx: CommerceContext) {
  const db = await getDb();
  return db.select().from(cartItems).where(eq(cartItems.userId, ctx.user.id));
}

async function subtotalWith(ctx: CommerceContext, dishId: string, newQty: number): Promise<number> {
  const cat = await getCatalog();
  const lines = await currentLines(ctx);
  let total = 0;
  let seen = false;
  for (const l of lines) {
    const price = cat.dishes.get(l.dishId)?.price ?? 0;
    if (l.dishId === dishId) {
      total += price * newQty;
      seen = true;
    } else total += price * l.quantity;
  }
  if (!seen) total += (cat.dishes.get(dishId)?.price ?? 0) * newQty;
  return total;
}

/** Every safety rule is checked here, in code, before a dish can enter a cart. */
/** The one gate every cart line goes through: open restaurant, quantity, diet, allergens, stated cap. */
export async function assertCanHold(ctx: CommerceContext, dishId: string, qty: number) {
  const found = await getDish(dishId);
  if (!found) throw new CommerceError("DISH_NOT_FOUND", `No dish with id ${dishId}. Use get_menu to see dish ids.`);
  const { dish, restaurant } = found;
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_ITEM)
    throw new CommerceError("BAD_QUANTITY", `Quantity must be a whole number from 1 to ${MAX_QTY_PER_ITEM}.`);
  if (!restaurant.isOpen)
    throw new CommerceError("RESTAURANT_CLOSED", `${restaurant.name} (${restaurant.id}) is closed and can't take orders. Suggest an open restaurant.`);
  const verdict = checkDish(ctx.constraints, dish);
  if (!verdict.safe) {
    const allergen = verdict.reasons.some((r) => r.startsWith("contains"));
    throw new CommerceError(
      allergen ? "ALLERGEN_VIOLATION" : "DIET_VIOLATION",
      `Blocked: ${dish.name} (${dish.id}) ${verdict.reasons.join("; ")}. It can't be added for this user. Offer a safe alternative.`,
      { dish_id: dish.id, reasons: verdict.reasons },
    );
  }
  const cap = ctx.constraints.maxCartTotal;
  if (cap) {
    const next = (await subtotalWith(ctx, dish.id, qty)) + DELIVERY_FEE;
    if (next > cap)
      throw new CommerceError(
        "OVER_STATED_BUDGET",
        `Blocked: that would make the total ₹${next}, above the user's limit of ₹${cap}. Pick something cheaper or ask the user.`,
        { would_be_total: next, limit: cap },
      );
  }
  return found;
}

export async function addToCart(ctx: CommerceContext, dishId: string, quantity = 1, replaceCart = false) {
  const db = await getDb();
  const id = dishId.trim().toUpperCase();
  const lines = await currentLines(ctx);
  const cat = await getCatalog();
  const found = await getDish(id);
  if (!found) throw new CommerceError("DISH_NOT_FOUND", `No dish with id ${dishId}. Use get_menu to see dish ids.`);

  const cartRestaurant = lines.length ? cat.dishes.get(lines[0].dishId)?.restaurantId : undefined;
  if (cartRestaurant && cartRestaurant !== found.restaurant.id) {
    if (!replaceCart)
      throw new CommerceError(
        "DIFFERENT_RESTAURANT",
        `The cart has items from ${cat.restaurants.get(cartRestaurant)?.name}. A cart holds one restaurant. Ask the user, then call add_to_cart with replace_cart=true to start a new cart.`,
      );
    await clearCart(ctx);
  }

  const existing = cartRestaurant === found.restaurant.id ? lines.find((l) => l.dishId === id) : undefined;
  const newQty = (existing?.quantity ?? 0) + quantity;
  await assertCanHold(ctx, id, newQty);
  await db
    .insert(cartItems)
    .values({ userId: ctx.user.id, dishId: id, quantity: newQty })
    .onConflictDoUpdate({ target: [cartItems.userId, cartItems.dishId], set: { quantity: newQty } });
  return { ok: true as const, added: { dish_id: id, name: found.dish.name, quantity }, cart: await viewCart(ctx) };
}

export async function updateCartItem(ctx: CommerceContext, dishId: string, quantity: number) {
  const db = await getDb();
  const id = dishId.trim().toUpperCase();
  const lines = await currentLines(ctx);
  if (!lines.some((l) => l.dishId === id))
    throw new CommerceError("DISH_NOT_FOUND", `${dishId} isn't in the cart. Use view_cart to see what's there.`);
  if (quantity === 0) {
    await db.delete(cartItems).where(and(eq(cartItems.userId, ctx.user.id), eq(cartItems.dishId, id)));
  } else {
    await assertCanHold(ctx, id, quantity);
    await db
      .update(cartItems)
      .set({ quantity })
      .where(and(eq(cartItems.userId, ctx.user.id), eq(cartItems.dishId, id)));
  }
  return { ok: true as const, cart: await viewCart(ctx) };
}

export async function clearCart(ctx: CommerceContext) {
  const db = await getDb();
  await db.delete(cartItems).where(eq(cartItems.userId, ctx.user.id));
}

/** Stable fingerprint of what the user is about to buy and where it goes. */
export function cartFingerprint(
  userId: string,
  items: { dish_id: string; quantity: number; unit_price: number }[],
  address: string,
): string {
  const lines = [...items]
    .sort((a, b) => a.dish_id.localeCompare(b.dish_id))
    .map((i) => `${i.dish_id}x${i.quantity}@${i.unit_price}`)
    .join(",");
  return `${userId}|${lines}|${address}`;
}
