import { randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "../db";
import { cartItems, orderConfirmations, orderItems, orders, type Order } from "../db/schema";
import { HIGH_VALUE_THRESHOLD } from "../domain/guardrails";
import { cartFingerprint, viewCart } from "./cart";
import { getCatalog } from "./catalog";
import type { CommerceContext } from "./context";
import { CommerceError } from "./errors";
import { CANCELLABLE, simulate } from "./simulator";

export function confirmationTtlSeconds(): number {
  const v = Number(process.env.CONFIRMATION_TTL_SECONDS);
  return Number.isFinite(v) && v > 0 ? v : 600;
}

function newId(prefix: string) {
  return `${prefix}_${randomBytes(9).toString("base64url")}`;
}

/**
 * Freezes the cart into a confirmation. The id is the only thing place_order accepts,
 * and it is bound to this exact cart + address, single-use, and expires.
 */
export async function previewOrder(ctx: CommerceContext) {
  const db = await getDb();
  const cart = await viewCart(ctx);
  if (!cart.items.length || !cart.restaurant) throw new CommerceError("CART_EMPTY", "The cart is empty. Add dishes first.");
  if (!cart.restaurant.is_open)
    throw new CommerceError("RESTAURANT_CLOSED", `${cart.restaurant.name} is closed and can't take orders.`);
  const unsafe = cart.items.filter((i) => !i.safe_for_you);
  if (unsafe.length)
    throw new CommerceError(
      "ALLERGEN_VIOLATION",
      `Cart has dishes that aren't safe for this user: ${unsafe.map((i) => `${i.name} (${i.dish_id})`).join(", ")}. Remove them first.`,
    );
  if (ctx.constraints.maxCartTotal && cart.total > ctx.constraints.maxCartTotal)
    throw new CommerceError("OVER_STATED_BUDGET", `Total ₹${cart.total} is above the user's limit of ₹${ctx.constraints.maxCartTotal}.`);

  const reasons: string[] = [];
  if (cart.total > HIGH_VALUE_THRESHOLD) reasons.push(`total ₹${cart.total} is above ₹${HIGH_VALUE_THRESHOLD}`);
  if (ctx.user.defaultBudget && cart.total > ctx.user.defaultBudget)
    reasons.push(`total ₹${cart.total} is above the user's budget of ₹${ctx.user.defaultBudget}`);

  const id = newId("cnf");
  const expiresAt = new Date(Date.now() + confirmationTtlSeconds() * 1000);
  const snapshot = {
    restaurant: { id: cart.restaurant.id, name: cart.restaurant.name },
    items: cart.items.map((i) => ({ dish_id: i.dish_id, name: i.name, quantity: i.quantity, unit_price: i.unit_price, line_total: i.line_total })),
    subtotal: cart.subtotal,
    delivery_fee: cart.delivery_fee,
    total: cart.total,
    eta_minutes: cart.eta_minutes,
    delivery_address: ctx.user.addressLine,
  };
  await db.insert(orderConfirmations).values({
    id,
    userId: ctx.user.id,
    cartFingerprint: cartFingerprint(ctx.user.id, cart.items, ctx.user.addressLine),
    snapshot,
    total: cart.total,
    requiresReconfirm: reasons.length > 0,
    expiresAt,
  });
  return {
    ok: true as const,
    confirmation_id: id,
    expires_at: expiresAt.toISOString(),
    ...snapshot,
    requires_reconfirmation: reasons.length > 0,
    reconfirmation_reason: reasons.length ? reasons.join("; ") : null,
    instructions:
      reasons.length > 0
        ? "Show this preview and ask the user to confirm. Because " +
          reasons.join(" and ") +
          ", ask them a second time before calling place_order with user_reconfirmed=true."
        : "Show this preview to the user and wait for an explicit yes before calling place_order.",
  };
}

export interface PlaceOptions {
  /** The user said yes a second time (needed when the preview flagged requires_reconfirmation). */
  userReconfirmed?: boolean;
}

export async function placeOrder(ctx: CommerceContext, confirmationId: string | undefined, opts: PlaceOptions = {}) {
  const db = await getDb();
  if (!confirmationId)
    throw new CommerceError("CONFIRMATION_REQUIRED", "place_order needs a confirmation_id from preview_order.");
  const [conf] = await db
    .select()
    .from(orderConfirmations)
    .where(and(eq(orderConfirmations.id, confirmationId.trim()), eq(orderConfirmations.userId, ctx.user.id)))
    .limit(1);
  if (!conf) throw new CommerceError("CONFIRMATION_INVALID", "Unknown confirmation_id. Call preview_order and show the user the preview.");
  if (conf.usedAt) throw new CommerceError("CONFIRMATION_USED", "That confirmation was already used. Each one places at most one order.");
  if (conf.expiresAt <= new Date())
    throw new CommerceError("CONFIRMATION_EXPIRED", "That confirmation expired. Call preview_order again and re-confirm with the user.");

  const cart = await viewCart(ctx);
  const fp = cartFingerprint(ctx.user.id, cart.items, ctx.user.addressLine);
  if (!cart.items.length || fp !== conf.cartFingerprint)
    throw new CommerceError("CART_CHANGED", "The cart or address changed since the preview. Call preview_order again and re-confirm.");
  if (!cart.restaurant?.is_open) throw new CommerceError("RESTAURANT_CLOSED", "The restaurant closed since the preview.");
  if (cart.items.some((i) => !i.safe_for_you))
    throw new CommerceError("ALLERGEN_VIOLATION", "The cart has a dish that isn't safe for this user.");
  if (conf.requiresReconfirm && !opts.userReconfirmed)
    throw new CommerceError(
      "RECONFIRMATION_REQUIRED",
      `This order is ₹${conf.total}. Ask the user to confirm once more, then call place_order with user_reconfirmed=true.`,
      { total: conf.total },
    );

  const cat = await getCatalog();
  const r = cat.restaurants.get(cart.restaurant.id)!;
  const prep = Math.max(...cart.items.map((i) => i.prep_minutes));
  const orderId = newId("ord");

  await db.transaction(async (tx) => {
    // Atomic single use: only one caller can flip used_at from NULL.
    const consumed = await tx
      .update(orderConfirmations)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(orderConfirmations.id, conf.id),
          isNull(orderConfirmations.usedAt),
          gt(orderConfirmations.expiresAt, new Date()),
        ),
      )
      .returning({ id: orderConfirmations.id });
    if (!consumed.length) throw new CommerceError("CONFIRMATION_USED", "That confirmation was already used.");
    await tx.insert(orders).values({
      id: orderId,
      userId: ctx.user.id,
      restaurantId: r.id,
      confirmationId: conf.id,
      subtotal: cart.subtotal,
      deliveryFee: cart.delivery_fee,
      total: cart.total,
      deliveryAddress: ctx.user.addressLine,
      deliveryLat: ctx.user.lat,
      deliveryLng: ctx.user.lng,
      prepMinutes: prep,
      etaMinutes: cart.eta_minutes ?? prep,
      status: "PLACED",
    });
    await tx.insert(orderItems).values(
      cart.items.map((i) => ({ orderId, dishId: i.dish_id, name: i.name, unitPrice: i.unit_price, quantity: i.quantity })),
    );
    await tx.delete(cartItems).where(eq(cartItems.userId, ctx.user.id));
  });

  return { ok: true as const, ...(await trackOrder(ctx, orderId)) };
}

async function loadOrder(ctx: CommerceContext, orderId: string): Promise<Order> {
  const db = await getDb();
  const [o] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId.trim()), eq(orders.userId, ctx.user.id)))
    .limit(1);
  if (!o) throw new CommerceError("ORDER_NOT_FOUND", `No order ${orderId} for this user.`);
  return o;
}

async function orderView(ctx: CommerceContext, o: Order) {
  const db = await getDb();
  const cat = await getCatalog();
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, o.id));
  const sim = simulate(o);
  if (sim.status !== o.status) {
    await db.update(orders).set({ status: sim.status }).where(eq(orders.id, o.id));
  }
  return {
    order_id: o.id,
    restaurant: { id: o.restaurantId, name: cat.restaurants.get(o.restaurantId)?.name ?? o.restaurantId },
    items: items.map((i) => ({ dish_id: i.dishId, name: i.name, quantity: i.quantity, unit_price: i.unitPrice })),
    total: o.total,
    delivery_address: o.deliveryAddress,
    placed_at: o.placedAt.toISOString(),
    eta_minutes: o.etaMinutes,
    can_cancel: CANCELLABLE.includes(sim.status),
    ...sim,
  };
}

export async function trackOrder(ctx: CommerceContext, orderId: string) {
  return orderView(ctx, await loadOrder(ctx, orderId));
}

export async function cancelOrder(ctx: CommerceContext, orderId: string, reason?: string) {
  const db = await getDb();
  const o = await loadOrder(ctx, orderId);
  const sim = simulate(o);
  if (!CANCELLABLE.includes(sim.status))
    throw new CommerceError("CANNOT_CANCEL", `Order is ${sim.status}; it can only be cancelled before it is out for delivery.`);
  const [updated] = await db
    .update(orders)
    .set({ cancelledAt: new Date(), cancelReason: reason ?? null, status: "CANCELLED" })
    .where(and(eq(orders.id, o.id), isNull(orders.cancelledAt)))
    .returning();
  return { ok: true as const, ...(await orderView(ctx, updated ?? o)) };
}

export async function listOrders(ctx: CommerceContext, limit = 10) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, ctx.user.id))
    .orderBy(desc(orders.placedAt))
    .limit(Math.min(limit, 50));
  return Promise.all(rows.map((o) => orderView(ctx, o)));
}

/** G2: what this user orders most, for "your usual?" suggestions. */
export async function usualOrders(ctx: CommerceContext) {
  const db = await getDb();
  const cat = await getCatalog();
  const rows = await db
    .select({ dishId: orderItems.dishId, name: orderItems.name, quantity: orderItems.quantity, restaurantId: orders.restaurantId })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(eq(orders.userId, ctx.user.id), isNull(orders.cancelledAt)));
  const tally = new Map<string, { dish_id: string; name: string; restaurant_id: string; times: number }>();
  for (const r of rows) {
    const t = tally.get(r.dishId) ?? { dish_id: r.dishId, name: r.name, restaurant_id: r.restaurantId, times: 0 };
    t.times += 1;
    tally.set(r.dishId, t);
  }
  return [...tally.values()]
    .sort((a, b) => b.times - a.times)
    .slice(0, 5)
    .map((t) => ({ ...t, restaurant_name: cat.restaurants.get(t.restaurant_id)?.name ?? t.restaurant_id }));
}
