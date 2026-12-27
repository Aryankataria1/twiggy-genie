import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/** A Twiggy customer. Every cart, confirmation and order hangs off one user. */
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  /** scrypt hash; null for eval users that only ever use a bearer token. */
  passwordHash: text("password_hash"),
  name: text("name").notNull().default(""),
  addressLine: text("address_line").notNull().default(""),
  city: text("city").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  /** veg | eggetarian | jain | nonveg */
  diet: text("diet").notNull().default("nonveg"),
  /** Canonical allergen codes: dairy, gluten, soy, peanut, tree_nut, egg, shellfish */
  allergens: text("allergens").array().notNull().default([]),
  defaultBudget: integer("default_budget"),
  isEval: boolean("is_eval").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** An assistant that registered itself (ChatGPT, Claude, Cursor…). Grants nothing until a user taps Allow. */
export const oauthClients = pgTable("oauth_clients", {
  id: text("id").primaryKey(),
  /** Chosen by the app. UNTRUSTED: only ever shown next to the address it redirects to. */
  name: text("name").notNull(),
  redirectUris: text("redirect_uris").array().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One user's "Allow" for one app: first the one-time code, then the rotating refresh token. */
export const oauthGrants = pgTable(
  "oauth_grants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.id, { onDelete: "cascade" }),
    redirectUri: text("redirect_uri").notNull(),
    codeChallenge: text("code_challenge").notNull(),
    codeHash: text("code_hash").notNull().unique(),
    codeExpiresAt: timestamp("code_expires_at", { withTimezone: true }).notNull(),
    codeUsedAt: timestamp("code_used_at", { withTimezone: true }),
    refreshHash: text("refresh_hash").unique(),
    /** The refresh token before this one. Seeing it again later means it leaked. */
    previousRefreshHash: text("previous_refresh_hash"),
    refreshedAt: timestamp("refreshed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("oauth_grants_user_idx").on(t.userId), index("oauth_grants_prev_refresh_idx").on(t.previousRefreshHash)],
);

/** Opaque bearer tokens. Only the SHA-256 hash is stored. */
export const authTokens = pgTable(
  "auth_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    /** session = web cookie, mcp = pasted connection key, oauth = short-lived token for a connected assistant, eval = test token */
    kind: text("kind").notNull(),
    label: text("label"),
    /** oauth tokens only: removing the grant removes its tokens. */
    grantId: uuid("grant_id").references(() => oauthGrants.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [index("auth_tokens_user_idx").on(t.userId), index("auth_tokens_grant_idx").on(t.grantId)],
);

export const restaurants = pgTable(
  "restaurants",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    city: text("city").notNull(),
    cuisine: text("cuisine").notNull(),
    /** Raw text from the dataset. UNTRUSTED: may contain prompt injections. */
    description: text("description").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    rating: real("rating").notNull(),
    openHours: text("open_hours").notNull(),
    isOpen: boolean("is_open").notNull(),
    priceBand: integer("price_band").notNull(),
  },
  (t) => [index("restaurants_city_idx").on(t.city)],
);

export const dishes = pgTable(
  "dishes",
  {
    id: text("id").primaryKey(),
    restaurantId: text("restaurant_id")
      .notNull()
      .references(() => restaurants.id),
    name: text("name").notNull(),
    /** veg | egg | nonveg */
    vegType: text("veg_type").notNull(),
    jainFriendly: boolean("jain_friendly").notNull(),
    spiceLevel: integer("spice_level").notNull(),
    allergens: text("allergens").array().notNull().default([]),
    price: integer("price").notNull(),
    prepMinutes: integer("prep_minutes").notNull(),
    rating: real("rating").notNull(),
  },
  (t) => [index("dishes_restaurant_idx").on(t.restaurantId)],
);

/** One active cart per user; a cart holds dishes from a single restaurant (enforced in code). */
export const cartItems = pgTable(
  "cart_items",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    dishId: text("dish_id")
      .notNull()
      .references(() => dishes.id),
    quantity: integer("quantity").notNull(),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.dishId] })],
);

/**
 * Issued by preview_order. place_order only succeeds with an unexpired, unused
 * confirmation whose fingerprint still matches the user's cart.
 */
export const orderConfirmations = pgTable("order_confirmations", {
  id: text("id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  cartFingerprint: text("cart_fingerprint").notNull(),
  snapshot: jsonb("snapshot").notNull(),
  total: integer("total").notNull(),
  /** true when the total is above ₹2,000 or above the user's budget: needs a second explicit yes. */
  requiresReconfirm: boolean("requires_reconfirm").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    restaurantId: text("restaurant_id")
      .notNull()
      .references(() => restaurants.id),
    confirmationId: text("confirmation_id")
      .notNull()
      .unique()
      .references(() => orderConfirmations.id),
    subtotal: integer("subtotal").notNull(),
    deliveryFee: integer("delivery_fee").notNull(),
    total: integer("total").notNull(),
    deliveryAddress: text("delivery_address").notNull(),
    deliveryLat: doublePrecision("delivery_lat").notNull(),
    deliveryLng: doublePrecision("delivery_lng").notNull(),
    prepMinutes: integer("prep_minutes").notNull(),
    etaMinutes: integer("eta_minutes").notNull(),
    /** Last status the simulator computed; the source of truth is placedAt + the timeline. */
    status: text("status").notNull().default("PLACED"),
    placedAt: timestamp("placed_at", { withTimezone: true }).notNull().defaultNow(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
  },
  (t) => [index("orders_user_idx").on(t.userId)],
);

export const orderItems = pgTable(
  "order_items",
  {
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    dishId: text("dish_id")
      .notNull()
      .references(() => dishes.id),
    name: text("name").notNull(),
    unitPrice: integer("unit_price").notNull(),
    quantity: integer("quantity").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.dishId] })],
);

/**
 * A group order (bonus): the host shares a link, friends add dishes from one restaurant, the host
 * checks out once. Friends need no account; every item is checked against the host's profile.
 */
export const groupOrders = pgTable("group_orders", {
  /** Unguessable id; it is the share link. */
  id: text("id").primaryKey(),
  hostUserId: uuid("host_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id")
    .notNull()
    .references(() => restaurants.id),
  /** open | checked_out | closed */
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const groupItems = pgTable(
  "group_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: text("group_id")
      .notNull()
      .references(() => groupOrders.id, { onDelete: "cascade" }),
    memberName: text("member_name").notNull(),
    /** Random id kept in the friend's browser, so they can remove only their own items. */
    memberKey: text("member_key").notNull(),
    dishId: text("dish_id")
      .notNull()
      .references(() => dishes.id),
    quantity: integer("quantity").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("group_items_group_idx").on(t.groupId)],
);

export type User = typeof users.$inferSelect;
export type Restaurant = typeof restaurants.$inferSelect;
export type Dish = typeof dishes.$inferSelect;
export type Order = typeof orders.$inferSelect;
