"use client";

import { useState } from "react";

type ToolOutput = { ok: true; data: Record<string, unknown> } | { ok: false; error: { code: string; message: string } };

const ICON: Record<string, string> = {
  search_restaurants: "🔎",
  get_menu: "📜",
  add_to_cart: "➕",
  update_cart_item: "✏️",
  view_cart: "🛒",
  preview_order: "🧾",
  place_order: "✅",
  track_order: "🛵",
  cancel_order: "✖️",
  get_profile: "👤",
  list_orders: "🕘",
};

function summarizeInput(input: unknown): string {
  if (!input || typeof input !== "object") return "";
  return Object.entries(input as Record<string, unknown>)
    .filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0))
    .map(([k, v]) => `${k}=${Array.isArray(v) ? v.join("|") : String(v)}`)
    .join(", ");
}

function summarizeOutput(name: string, out: ToolOutput): string {
  if (!out.ok) return `${out.error.code}: ${out.error.message}`;
  const d = out.data as Record<string, unknown> & Record<string, Record<string, unknown> | undefined>;
  switch (name) {
    case "search_restaurants":
      return `${d.total_matches} restaurants${d.hidden_unsafe_dishes ? ` · ${d.hidden_unsafe_dishes} unsafe dishes hidden` : ""}${d.closed_restaurants_skipped ? ` · ${d.closed_restaurants_skipped} closed skipped` : ""}`;
    case "get_menu":
      return `${d.restaurant?.name}: ${d.safe_dish_count}/${d.dishes?.length} dishes safe${d.restaurant?.description_flagged ? " · ⚠ injected text removed" : ""}`;
    case "add_to_cart":
    case "update_cart_item":
    case "view_cart": {
      const c = (d.cart ?? d) as Record<string, unknown>;
      return `${c.item_count} items · ₹${c.total}`;
    }
    case "preview_order":
      return `₹${d.total} · ${d.confirmation_id}${d.requires_reconfirmation ? " · needs 2nd yes" : ""}`;
    case "place_order":
    case "track_order":
    case "cancel_order":
      return `${d.order_id} · ${d.status}`;
    default:
      return "ok";
  }
}

/** G1: a readable trace of every tool call Genie makes. */
export default function ToolTrace({
  name,
  state,
  input,
  output,
}: {
  name: string;
  state: string;
  input: unknown;
  output?: ToolOutput;
}) {
  const [open, setOpen] = useState(false);
  const done = state === "output-available";
  const failed = state === "output-error" || (done && output && !output.ok);
  const blocked = failed && output && !output.ok && /VIOLATION|CLOSED|BUDGET|CONFIRMATION|RECONFIRM/.test(output.error.code);

  return (
    <div
      className={`rounded-lg border text-xs ${blocked ? "border-amber-300 bg-amber-50" : failed ? "border-red-200 bg-red-50" : "border-line bg-background"}`}
    >
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left">
        <span>{ICON[name] ?? "🔧"}</span>
        <span className="font-mono font-medium">{name}</span>
        <span className="truncate text-muted">{summarizeInput(input)}</span>
        <span className="ml-auto shrink-0">
          {!done && state !== "output-error" ? (
            <span className="text-muted">running…</span>
          ) : blocked ? (
            <span className="text-amber-700">🛡 blocked</span>
          ) : failed ? (
            <span className="text-red-600">error</span>
          ) : (
            <span className="text-emerald-700">✓</span>
          )}
        </span>
      </button>
      {done && output && <div className={`px-2.5 pb-1.5 ${blocked ? "text-amber-800" : "text-muted"}`}>{summarizeOutput(name, output)}</div>}
      {open && (
        <pre className="max-h-64 overflow-auto border-t border-line px-2.5 py-2 font-mono text-[10px] leading-snug whitespace-pre-wrap">
          {JSON.stringify({ input, output }, null, 2)}
        </pre>
      )}
    </div>
  );
}
