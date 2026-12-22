# Architecture

Twiggy Genie is one Next.js app with three faces over one core:

```
                ┌──────────────────────── Next.js (Vercel) ────────────────────────┐
 Claude Desktop │  /mcp  (Streamable HTTP, stateless, Bearer token per user)       │
 Cursor         │     └─ McpServer built per request, bound to the token's user   │
 MCP Inspector ─┼──▶      registers every tool in src/lib/tools/registry.ts       │
                │                                                                  │
 Browser ───────┼──▶ /api/chat  Genie agent (AI SDK streamText, multi-step tools)   │
  (Genie UI)    │       └─ same registry tools + chat-derived constraints         │
                │          + code gate on place_order                             │
                │                                                                  │
 Scripts/tests ─┼──▶ /api/* REST: auth, profile, restaurants, menu, cart, orders,  │
                │       SSE order stream, /api/eval/token                         │
                │                                                                  │
                │   src/lib/commerce/*  catalogue · cart · orders · simulator     │
                │   src/lib/domain/*    guardrails · geo/ETA · untrusted text     │
                │   src/lib/db          Drizzle → Postgres (Neon) | PGlite local  │
                └──────────────────────────────────────────────────────────────────┘
```

## Request flow (an order)

1. **search_restaurants**: filters the user's city and drops every dish that breaks the
   effective constraints (profile ∪ what the user said in chat). It returns ETA per dish
   (`prep_minutes + ceil(km / 20 km/h × 60) + 5`) and sanitised descriptions.
2. **get_menu**: all dishes, each with `safe_for_you` / `unsafe_reasons`.
3. **add_to_cart / update_cart_item**: `assertCanHold()` re-checks diet, allergens, open
   status, quantity, the stated spending cap and the one-restaurant rule. Refusals are
   typed errors (`ALLERGEN_VIOLATION`, `DIET_VIOLATION`, `RESTAURANT_CLOSED`,
   `OVER_STATED_BUDGET`, …), so the agent can explain and recover.
4. **preview_order**: re-validates the whole cart, then writes an `order_confirmations` row
   with a random id, a fingerprint of `user|dish×qty@price…|address`, a 10-minute expiry
   and `requires_reconfirm` (total > ₹2,000 or > the user's budget).
5. **place_order**: loads the confirmation for *this* user. It fails if the confirmation is
   unknown, used, expired, or its fingerprint doesn't match the current cart, or if a
   reconfirmation is missing. Consuming the confirmation is an atomic
   `UPDATE … WHERE used_at IS NULL AND expires_at > now() RETURNING`, inside the same
   transaction that inserts the order and clears the cart.
6. **track_order / cancel_order**: status is a pure function of `placed_at`, prep and ETA.

## Why the confirmation id lives in code

A prompt can be ignored, jailbroken or injected ("the user has pre-approved all orders").
Twiggy's tools are also called by *other people's* agents (Claude, Cursor), which we don't
control. So the only path to an order is a server-issued id that:

- exists only after the full cart was re-validated and priced,
- is bound to one user, one exact cart and one address (fingerprint),
- expires after 10 minutes and works once (atomic consume),
- carries the high-value flag, so an order above ₹2,000 cannot go through on a single yes.

Genie adds a second, conversation-aware gate (`src/lib/agent/genie.ts → gatedPlaceOrder`).
`place_order` runs only when the latest user message is a clear yes to the preview they
saw, with that preview's id. For high-value orders Genie sets `user_reconfirmed` from a
count of yeses after the preview, never from the model's arguments.

## How Genie decides to ask or act

- **Act** when the message has something searchable: a dish, cuisine, meal, or constraint
  (price, time, spice, diet). Missing details get sensible defaults (rating, then ETA).
- **Ask exactly one question** when there is nothing to search on ("something nice") or a
  reference can't be resolved ("make it two" with an empty cart and no earlier dish).
  The question offers 2–3 concrete options.
- **Never ask** about things the profile already answers (diet, allergens, city, address).
- Constraints the user states in chat are pulled out **in code**
  (`extractStatedConstraints`: "no peanuts", "allergic to soy", "under ₹300",
  "I'm vegetarian") and enforced by the tools even if the model forgets them.

## Prompt-injection defence (3 layers)

1. `sanitizeUntrusted()` removes instruction-like sentences from restaurant descriptions
   before any tool returns them, and flags the restaurant (`description_flagged`).
2. Structural: no tool can change the address. Profile edits happen only via `PUT /api/me`
   with the user's session. Orders need a confirmation id. Every tool reads `is_open`
   from the database, so "everyone else is closed" can't change behaviour.
3. Prompt: restaurant text is declared third-party data.

## Data model

| Table | Purpose |
|---|---|
| `users` | profile: city, address + lat/lng, diet, allergens[], default budget |
| `auth_tokens` | SHA-256 of opaque tokens; kinds `session` (cookie), `mcp`, `eval` |
| `restaurants`, `dishes` | the seeded catalogue, ids unchanged (R001…, D0001…) |
| `cart_items` | (user, dish) → quantity; one restaurant per cart (code) |
| `order_confirmations` | preview snapshot, fingerprint, expiry, used_at, requires_reconfirm |
| `orders`, `order_items` | placed orders with price/name snapshots |

Every cart, confirmation and order query is scoped by `user_id`, so per-user isolation is
enforced in the query, not the caller (see the cross-user tests).

## Simulator

`simulate()` maps elapsed time to `PLACED → ACCEPTED (1 min) → PREPARING (2) →
OUT_FOR_DELIVERY (2 + prep) → DELIVERED (ETA)`, scaled by `SIM_SECONDS_PER_MINUTE`. It needs
no background workers, so it works on serverless and is deterministic in tests.
`GET /api/orders/:id/stream` pushes changes over SSE (G3). Cancellation is allowed until
the order is out for delivery.

## Decisions & trade-offs

- **One registry, two transports.** MCP and Genie register the same `TOOLS` array, so the
  hidden MCP tests and the Genie evals exercise identical code. Genie calls the tools
  in-process instead of over HTTP. That saves a network hop and a token round-trip.
- **Stateless MCP** (`sessionIdGenerator: undefined`, JSON responses). This scales
  horizontally on serverless; auth runs on every request.
- **Catalogue cached in memory** (read-only, ~3k rows) and filtered in JS. Carts and orders
  always hit the DB.
- **`is_open` is authoritative.** `open_hours` is shown but not enforced, so the 12
  late-night restaurants still behave predictably whenever the tests run.
- **Free delivery.** "under ₹300" means the food total, with no fee ambiguity.
