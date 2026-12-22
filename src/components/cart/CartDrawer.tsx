"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { restaurantImage } from "@/lib/food-images";
import { FoodImg, Rating, VegMark } from "../ui/Food";
import { Drawer, Modal } from "../ui/Sheet";
import { useCart } from "./CartContext";
import QtyButton from "./QtyButton";

export default function CartDrawer() {
  const { cart, open, setOpen, setCheckoutOpen, pendingSwap, resolveSwap } = useCart();
  const empty = !cart || cart.items.length === 0;

  return (
    <>
      <Drawer open={open} onClose={() => setOpen(false)} label="Your cart">
        <div className="flex items-center justify-between px-6 pb-3 pt-5">
          <div>
            <h2 className="font-display text-2xl font-bold">Your cart</h2>
            {!empty && <p className="text-xs text-muted">{cart.item_count} item{cart.item_count === 1 ? "" : "s"}</p>}
          </div>
          <button onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-full bg-surface-2 text-lg transition hover:bg-line" aria-label="Close cart">
            ✕
          </button>
        </div>

        {empty ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 pb-16 text-center">
            <motion.div className="text-7xl" animate={{ rotate: [0, -8, 8, 0] }} transition={{ repeat: Infinity, duration: 3 }}>
              🛍️
            </motion.div>
            <div className="font-display text-xl font-bold">Your cart is hungry</div>
            <p className="text-sm text-muted">Browse restaurants or just tell Genie what you&apos;re craving.</p>
            <div className="mt-2 flex gap-2">
              <Link href="/explore" onClick={() => setOpen(false)} className="btn-ghost">
                Browse food
              </Link>
              <Link href="/" onClick={() => setOpen(false)} className="btn">
                Ask Genie ✨
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto px-6 pb-4">
              {cart.restaurant && (
                <Link href={`/restaurants/${cart.restaurant.id}`} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-2xl bg-surface p-3 ring-1 ring-line transition hover:ring-brand/40">
                  <FoodImg image={restaurantImage(cart.restaurant.cuisine, cart.items.map((i) => i.name))} cuisine={cart.restaurant.cuisine} width={160} className="h-12 w-12 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{cart.restaurant.name}</div>
                    <div className="text-xs text-muted">
                      {cart.restaurant.cuisine} · {cart.restaurant.distance_km} km
                    </div>
                  </div>
                  <Rating value={cart.restaurant.rating} />
                </Link>
              )}
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {cart.items.map((i) => (
                    <motion.li
                      key={i.dish_id}
                      layout
                      initial={{ opacity: 0, x: 30 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -30, height: 0 }}
                      className="flex items-center gap-3 rounded-2xl bg-surface p-2.5 ring-1 ring-line"
                    >
                      <FoodImg name={i.name} width={160} className="h-14 w-14 shrink-0 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <VegMark type={i.veg_type} size={12} />
                          <span className="truncate text-sm font-semibold">{i.name}</span>
                        </div>
                        <div className="text-xs text-muted">₹{i.unit_price} each</div>
                        {!i.safe_for_you && <div className="text-[11px] font-medium text-nonveg">Not safe for your profile: remove it</div>}
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <QtyButton dishId={i.dish_id} name={i.name} size="sm" />
                        <span className="text-sm font-bold tabular-nums">₹{i.line_total}</span>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
              {cart.warnings.length > 0 && (
                <div className="space-y-1 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
                  {cart.warnings.map((w) => (
                    <div key={w}>⚠️ {w}</div>
                  ))}
                </div>
              )}
            </div>
            <div className="border-t border-line bg-surface px-6 pb-6 pt-4">
              <div className="mb-1 flex justify-between text-sm text-muted">
                <span>Item total</span>
                <span className="tabular-nums">₹{cart.subtotal}</span>
              </div>
              <div className="mb-3 flex justify-between text-sm text-muted">
                <span>Delivery</span>
                <span className="font-semibold text-veg">FREE</span>
              </div>
              <div className="mb-4 flex items-end justify-between">
                <div>
                  <div className="text-xs text-muted">To pay</div>
                  <motion.div key={cart.total} initial={{ scale: 1.15 }} animate={{ scale: 1 }} className="font-display text-3xl font-extrabold tabular-nums">
                    ₹{cart.total}
                  </motion.div>
                </div>
                {cart.eta_minutes && <div className="rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold">🛵 ~{cart.eta_minutes} min</div>}
              </div>
              <button
                data-cursor="Go"
                className="btn w-full py-3.5 text-base"
                disabled={cart.items.some((i) => !i.safe_for_you) || cart.restaurant?.is_open === false}
                onClick={() => {
                  setOpen(false);
                  setCheckoutOpen(true);
                }}
              >
                Review &amp; place order →
              </button>
            </div>
          </>
        )}
      </Drawer>

      <Modal open={Boolean(pendingSwap)} onClose={() => void resolveSwap(false)} label="Start a new cart?">
        <div className="p-6 text-center">
          <div className="text-5xl">🔁</div>
          <h3 className="mt-3 font-display text-xl font-bold">Start a new cart?</h3>
          <p className="mt-2 text-sm text-muted">
            Your cart has dishes from another restaurant. A cart holds one restaurant at a time, so adding <strong>{pendingSwap?.name}</strong> will clear it.
          </p>
          <div className="mt-5 flex gap-2">
            <button className="btn-ghost flex-1" onClick={() => void resolveSwap(false)}>
              Keep my cart
            </button>
            <button className="btn flex-1" onClick={() => void resolveSwap(true)}>
              Clear &amp; add
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
