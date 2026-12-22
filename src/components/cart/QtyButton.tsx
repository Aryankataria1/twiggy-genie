"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCart } from "./CartContext";

/** "ADD" that turns into a − n + stepper once the dish is in the cart. */
export default function QtyButton({ dishId, name, disabled, reason, size = "md" }: { dishId: string; name: string; disabled?: boolean; reason?: string; size?: "sm" | "md" }) {
  const { qtyOf, add, setQty, busyId } = useCart();
  const qty = qtyOf(dishId);
  const busy = busyId === dishId;
  const h = size === "sm" ? "h-8 text-xs" : "h-9 text-sm";

  if (disabled) {
    return (
      <span title={reason} className={`inline-flex ${h} items-center rounded-full border border-dashed border-line px-3 text-[11px] font-semibold text-muted`}>
        Not for you
      </span>
    );
  }

  return (
    <div className={`relative inline-flex ${h} min-w-[92px] items-center justify-center`}>
      <AnimatePresence mode="popLayout" initial={false}>
        {qty === 0 ? (
          <motion.button
            key="add"
            data-cursor="Add"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            whileTap={{ scale: 0.9 }}
            disabled={busy}
            onClick={(e) => {
              e.stopPropagation();
              void add(dishId, name);
            }}
            className={`inline-flex ${h} w-full items-center justify-center gap-1 rounded-full border-2 border-brand bg-surface px-4 font-bold tracking-wide text-brand shadow-sm transition hover:bg-brand hover:text-white disabled:opacity-60`}
          >
            {busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand border-t-transparent" /> : "ADD"}
            {!busy && <span className="text-base leading-none">+</span>}
          </motion.button>
        ) : (
          <motion.div
            key="stepper"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className={`inline-flex ${h} w-full items-center justify-between rounded-full bg-brand px-1 font-bold text-white shadow-[0_6px_16px_-6px_rgb(255_90_31/0.8)]`}
            onClick={(e) => e.stopPropagation()}
          >
            <button aria-label={`Remove one ${name}`} disabled={busy} onClick={() => void setQty(dishId, qty - 1)} className="grid h-7 w-7 place-items-center rounded-full text-lg transition hover:bg-white/20">
              −
            </button>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={qty} initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 10, opacity: 0 }} className="tabular-nums">
                {qty}
              </motion.span>
            </AnimatePresence>
            <button aria-label={`Add one more ${name}`} disabled={busy || qty >= 20} onClick={() => void setQty(dishId, qty + 1)} className="grid h-7 w-7 place-items-center rounded-full text-lg transition hover:bg-white/20">
              +
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
