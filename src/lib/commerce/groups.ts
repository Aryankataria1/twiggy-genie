import { randomBytes } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "../db";
import { groupItems, groupOrders, users, type User } from "../db/schema";
import { addToCart, assertCanHold, clearCart, viewCart } from "./cart";
import { getCatalog, getMenu } from "./catalog";
import { buildContext, tighten, type CommerceContext } from "./context";
import { CommerceError } from "./errors";

/**
 * Group orders (bonus): the host opens a group for one restaurant and shares the link. Friends add
 * dishes without an account. At checkout the host's cart is filled from the group and goes through
 * the normal preview_order → place_order flow.
 *
 * Safety: the order belongs to the host, so every friend's item must be safe for the host's profile
 * (diet + allergens), and also for any allergies the friend declares. The same assertCanHold() that
 * guards add_to_cart is used, and checkout re-adds every line through addToCart(), so nothing skips it.
 */

export const GROUP_TTL_HOURS = 6;
export const MAX_GROUP_LINES = 50;
export const MAX_QTY_PER_FRIEND_LINE = 10;

type GroupRow = typeof groupOrders.$inferSelect;

function hostContext(host: User, friendAllergens: string[] = []): CommerceContext {
  return tighten(buildContext(host, "rest"), { avoid_allergens: friendAllergens });
}

async function loadGroup(id: string): Promise<{ group: GroupRow; host: User }> {
  const db = await getDb();
  const clean = String(id ?? "").trim();
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(clean)) throw new CommerceError("GROUP_NOT_FOUND", "This group link isn't valid.");
  const [row] = await db
    .select({ group: groupOrders, host: users })
    .from(groupOrders)
    .innerJoin(users, eq(users.id, groupOrders.hostUserId))
    .where(eq(groupOrders.id, clean));
  if (!row) throw new CommerceError("GROUP_NOT_FOUND", "This group order doesn't exist.");
  return row;
}

function isOpen(g: GroupRow) {
  return g.status === "open" && g.expiresAt.getTime() > Date.now();
}

function assertOpen(g: GroupRow) {
  if (!isOpen(g))
    throw new CommerceError("GROUP_CLOSED", g.status === "checked_out" ? "The host has already checked out this group order." : "This group order has closed.");
}

export async function createGroup(ctx: CommerceContext, restaurantId: string) {
  const cat = await getCatalog();
  const r = cat.restaurants.get(String(restaurantId ?? "").trim().toUpperCase());
  if (!r) throw new CommerceError("RESTAURANT_NOT_FOUND", `No restaurant with id ${restaurantId}.`);
  if (!r.isOpen) throw new CommerceError("RESTAURANT_CLOSED", `${r.name} is closed, so it can't take a group order.`);
  const db = await getDb();
  const id = randomBytes(12).toString("base64url");
  await db.insert(groupOrders).values({
    id,
    hostUserId: ctx.user.id,
    restaurantId: r.id,
    expiresAt: new Date(Date.now() + GROUP_TTL_HOURS * 3600_000),
  });
  return { group_id: id };
}

/** What anyone with the link sees. Never includes the host's email or address. */
export async function groupView(id: string, viewer: { userId?: string; memberKey?: string } = {}) {
  const { group, host } = await loadGroup(id);
  const db = await getDb();
  const cat = await getCatalog();
  const rows = await db.select().from(groupItems).where(eq(groupItems.groupId, group.id)).orderBy(asc(groupItems.createdAt));
  const menu = await getMenu(hostContext(host), group.restaurantId, { only_safe: true });

  const items = rows.map((i) => {
    const d = cat.dishes.get(i.dishId)!;
    return {
      id: i.id,
      member_name: i.memberName,
      dish_id: i.dishId,
      name: d.name,
      veg_type: d.vegType,
      unit_price: d.price,
      quantity: i.quantity,
      line_total: d.price * i.quantity,
      mine: Boolean(viewer.memberKey && viewer.memberKey === i.memberKey),
    };
  });
  const members = new Map<string, { name: string; items: number; total: number }>();
  for (const i of items) {
    const m = members.get(i.member_name) ?? { name: i.member_name, items: 0, total: 0 };
    m.items += i.quantity;
    m.total += i.line_total;
    members.set(i.member_name, m);
  }
  return {
    group_id: group.id,
    status: isOpen(group) ? "open" : group.status === "open" ? "expired" : group.status,
    expires_at: group.expiresAt.toISOString(),
    is_host: viewer.userId === host.id,
    host_name: (host.name || "Your friend").split(" ")[0],
    host_rules: { diet: menu.applied_constraints.diet, avoid_allergens: menu.applied_constraints.avoid_allergens },
    restaurant: menu.restaurant,
    menu: menu.dishes,
    items,
    members: [...members.values()],
    total: items.reduce((s, i) => s + i.line_total, 0),
  };
}

export interface FriendItemInput {
  name?: string;
  member_key?: string;
  dish_id?: string;
  quantity?: number;
  allergens?: string[];
}

export async function addGroupItem(id: string, input: FriendItemInput) {
  const { group, host } = await loadGroup(id);
  assertOpen(group);
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ");
  const key = String(input.member_key ?? "");
  if (name.length < 1 || name.length > 30) throw new CommerceError("BAD_MEMBER", "Tell the group your name (up to 30 characters).");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(key)) throw new CommerceError("BAD_MEMBER", "Missing member key. Reload the page and try again.");
  const qty = Number(input.quantity ?? 1);
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_FRIEND_LINE)
    throw new CommerceError("BAD_QUANTITY", `Quantity must be a whole number from 1 to ${MAX_QTY_PER_FRIEND_LINE}.`);

  const cat = await getCatalog();
  const dishId = String(input.dish_id ?? "").trim().toUpperCase();
  const dish = cat.dishes.get(dishId);
  if (!dish || dish.restaurantId !== group.restaurantId)
    throw new CommerceError("DISH_NOT_FOUND", "That dish isn't on this restaurant's menu.");

  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(groupItems).where(eq(groupItems.groupId, group.id));
  if (n >= MAX_GROUP_LINES) throw new CommerceError("GROUP_FULL", "This group order is full.");

  const [existing] = await db
    .select()
    .from(groupItems)
    .where(and(eq(groupItems.groupId, group.id), eq(groupItems.memberKey, key), eq(groupItems.dishId, dishId)));
  const newQty = (existing?.quantity ?? 0) + qty;
  if (newQty > MAX_QTY_PER_FRIEND_LINE)
    throw new CommerceError("BAD_QUANTITY", `Up to ${MAX_QTY_PER_FRIEND_LINE} of one dish per person.`);

  // Same gate as add_to_cart: open restaurant, diet and allergens of the host, plus the friend's own allergies.
  await assertCanHold(hostContext(host, Array.isArray(input.allergens) ? input.allergens.map(String) : []), dishId, newQty);

  if (existing) await db.update(groupItems).set({ quantity: newQty }).where(eq(groupItems.id, existing.id));
  else await db.insert(groupItems).values({ groupId: group.id, memberName: name, memberKey: key, dishId, quantity: qty });
  return groupView(id, { memberKey: key });
}

/** A friend removes one of their own lines; the host can remove any line. */
export async function removeGroupItem(id: string, itemId: string, who: { memberKey?: string; userId?: string }) {
  const { group, host } = await loadGroup(id);
  assertOpen(group);
  const db = await getDb();
  const [item] = await db
    .select()
    .from(groupItems)
    .where(and(eq(groupItems.groupId, group.id), sql`${groupItems.id}::text = ${String(itemId)}`));
  if (!item) throw new CommerceError("ORDER_NOT_FOUND", "That item isn't in this group.");
  const allowed = (who.userId && who.userId === host.id) || (who.memberKey && who.memberKey === item.memberKey);
  if (!allowed) throw new CommerceError("NOT_GROUP_HOST", "Only the person who added it, or the host, can remove it.");
  await db.delete(groupItems).where(eq(groupItems.id, item.id));
  return groupView(id, { memberKey: who.memberKey, userId: who.userId });
}

/**
 * Host only: fill the host's cart with everyone's items, then the normal checkout takes over
 * (preview_order issues the confirmation id; place_order needs it; above ₹2,000 a second yes).
 */
export async function checkoutGroup(ctx: CommerceContext, id: string) {
  const { group, host } = await loadGroup(id);
  if (host.id !== ctx.user.id) throw new CommerceError("NOT_GROUP_HOST", "Only the host can check out a group order.");
  assertOpen(group);
  const db = await getDb();
  const rows = await db.select().from(groupItems).where(eq(groupItems.groupId, group.id));
  if (!rows.length) throw new CommerceError("CART_EMPTY", "Nobody has added anything yet.");

  const totals = new Map<string, number>();
  for (const r of rows) totals.set(r.dishId, (totals.get(r.dishId) ?? 0) + r.quantity);

  // Check every line first, so a failure leaves the host's existing cart untouched.
  for (const [dishId, qty] of totals) await assertCanHold(ctx, dishId, qty);
  await clearCart(ctx);
  for (const [dishId, qty] of totals) await addToCart(ctx, dishId, qty);

  await db.update(groupOrders).set({ status: "checked_out" }).where(eq(groupOrders.id, group.id));
  return { ok: true as const, cart: await viewCart(ctx) };
}
