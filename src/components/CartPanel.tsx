"use client";

import type { CartData } from "./types";

const VEG_DOT: Record<string, string> = { veg: "border-emerald-600 after:bg-emerald-600", egg: "border-amber-500 after:bg-amber-500", nonveg: "border-red-600 after:bg-red-600" };

export function VegMark({ type }: { type: string }) {
  return (
    <span
      title={type}
      className={`relative inline-block h-3 w-3 shrink-0 rounded-[2px] border after:absolute after:inset-[2px] after:rounded-full ${VEG_DOT[type] ?? VEG_DOT.veg}`}
    />
  );
}

export default function CartPanel({ cart }: { cart: CartData | null }) {
  return (
    <section className="card p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Your cart</h2>
      </div>
      {!cart || cart.items.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Empty. Tell Genie what you&apos;re craving.</p>
      ) : (
        <>
          <div className="mt-2 text-sm">
            <div className="font-medium">{cart.restaurant?.name}</div>
            <div className="text-xs text-muted">
              {cart.restaurant?.cuisine} · ★ {cart.restaurant?.rating} · {cart.restaurant?.distance_km} km
            </div>
          </div>
          <ul className="mt-3 space-y-2">
            {cart.items.map((i) => (
              <li key={i.dish_id} className="flex items-start gap-2 text-sm">
                <span className="mt-1">
                  <VegMark type={i.veg_type} />
                </span>
                <div className="flex-1">
                  <div>
                    {i.name} <span className="text-muted">× {i.quantity}</span>
                  </div>
                  <div className="text-[11px] text-muted">
                    {"🌶".repeat(i.spice_level)} {i.allergens.length ? `· contains ${i.allergens.join(", ")}` : ""}
                  </div>
                </div>
                <div className="tabular-nums">₹{i.line_total}</div>
              </li>
            ))}
          </ul>
          <div className="mt-3 border-t border-line pt-3 text-sm space-y-1">
            <div className="flex justify-between text-muted">
              <span>Delivery</span>
              <span>{cart.delivery_fee === 0 ? "Free" : `₹${cart.delivery_fee}`}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span>Total</span>
              <span className="tabular-nums">₹{cart.total}</span>
            </div>
            {cart.eta_minutes !== null && <div className="text-xs text-muted">Arrives in ~{cart.eta_minutes} min</div>}
          </div>
          {cart.warnings.length > 0 && (
            <ul className="mt-3 space-y-1">
              {cart.warnings.map((w) => (
                <li key={w} className="rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-800">
                  {w}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] text-muted">Genie always shows a preview and waits for your “yes” before ordering.</p>
        </>
      )}
    </section>
  );
}
