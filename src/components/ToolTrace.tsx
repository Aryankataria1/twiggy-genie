"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

export type ToolOutput = { ok: true; data: Record<string, unknown> } | { ok: false; error: { code: string; message: string } };

const META: Record<string, { icon: string; doing: string; done: string }> = {
  search_restaurants: { icon: "🔎", doing: "Searching restaurants", done: "Searched restaurants" },
  get_menu: { icon: "📜", doing: "Reading the menu", done: "Read the menu" },
  add_to_cart: { icon: "➕", doing: "Adding to cart", done: "Added to cart" },
  update_cart_item: { icon: "✏️", doing: "Updating cart", done: "Updated cart" },
  view_cart: { icon: "🛍️", doing: "Checking your cart", done: "Checked your cart" },
  preview_order: { icon: "🧾", doing: "Preparing your bill", done: "Prepared your bill" },
  place_order: { icon: "✅", doing: "Placing order", done: "Placed order" },
  track_order: { icon: "🛵", doing: "Tracking order", done: "Tracked order" },
  cancel_order: { icon: "✖️", doing: "Cancelling order", done: "Cancelled order" },
  get_profile: { icon: "🙂", doing: "Reading your profile", done: "Read your profile" },
  list_orders: { icon: "🕘", doing: "Looking at past orders", done: "Looked at past orders" },
};

function summarizeInput(input: unknown): string {
  if (!input || typeof input !== "object") return "";
  return Object.entries(input as Record<string, unknown>)
    .filter(([, v]) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0))
    .map(([k, v]) => `${k}=${Array.isArray(v) ? v.join("|") : String(v)}`)
    .join(" · ");
}

function summarizeOutput(name: string, out: ToolOutput): string {
  if (!out.ok) return out.error.message;
  const d = out.data as Record<string, unknown> & Record<string, Record<string, unknown> | undefined>;
  switch (name) {
    case "search_restaurants":
      return `${d.total_matches} restaurants${d.hidden_unsafe_dishes ? ` · ${d.hidden_unsafe_dishes} unsafe dishes hidden` : ""}${d.closed_restaurants_skipped ? ` · ${d.closed_restaurants_skipped} closed skipped` : ""}`;
    case "get_menu":
      return `${d.restaurant?.name}: ${d.safe_dish_count}/${(d.dishes as unknown as unknown[] | undefined)?.length} dishes safe${d.restaurant?.description_flagged ? " · 🛡 injected text removed" : ""}`;
    case "add_to_cart":
    case "update_cart_item":
    case "view_cart": {
      const c = (d.cart ?? d) as Record<string, unknown>;
      return `${c.item_count} ${c.item_count === 1 ? "item" : "items"} · ₹${c.total}`;
    }
    case "preview_order":
      return `₹${d.total}${d.requires_reconfirmation ? " · needs a 2nd yes" : ""}`;
    case "place_order":
    case "track_order":
    case "cancel_order":
      return `${d.order_id} · ${d.status}`;
    default:
      return "done";
  }
}

export function isBlocked(output?: ToolOutput) {
  return Boolean(output && !output.ok && /VIOLATION|CLOSED|BUDGET|CONFIRMATION|RECONFIRM|DIFFERENT_RESTAURANT/.test(output.error.code));
}

/** G1: a readable trace of every tool call Genie makes; click to see the raw input/output. */
export default function ToolTrace({ name, state, input, output }: { name: string; state: string; input: unknown; output?: ToolOutput }) {
  const [open, setOpen] = useState(false);
  const done = state === "output-available";
  const errored = state === "output-error" || (done && output && !output.ok);
  const blocked = isBlocked(output);
  const m = META[name] ?? { icon: "🔧", doing: name, done: name };

  return (
    <motion.div layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="text-xs">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`group flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-left transition ${
          blocked ? "border-warn-line bg-warn text-warn-fg" : errored ? "border-err-line bg-err text-nonveg" : "border-line bg-surface hover:border-brand/40"
        }`}
        title="Show the tool call"
      >
        {!done && state !== "output-error" ? (
          <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent" />
        ) : (
          <span className="shrink-0">{blocked ? "🛡" : m.icon}</span>
        )}
        <span className="shrink-0 font-semibold">{!done && state !== "output-error" ? `${m.doing}…` : blocked ? "Blocked by a safety rule" : m.done}</span>
        {done && output && <span className="truncate text-muted">· {summarizeOutput(name, output)}</span>}
        <span className="ml-1 shrink-0 text-muted transition group-hover:text-foreground">{open ? "▴" : "▾"}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-1.5 rounded-2xl bg-night p-3 font-mono text-[10px] leading-snug text-white/80">
              <div className="text-brand-2">
                {name}({summarizeInput(input)})
              </div>
              <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap">{JSON.stringify(output, null, 2)}</pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
