"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { FoodImg, VegMark } from "../ui/Food";
import { Modal } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { callTool, useCart } from "./CartContext";

interface Preview {
  confirmation_id: string;
  expires_at: string;
  restaurant: { name: string };
  items: { dish_id: string; name: string; quantity: number; unit_price: number; line_total: number }[];
  total: number;
  eta_minutes: number;
  delivery_address: string;
  requires_reconfirmation: boolean;
  reconfirmation_reason: string | null;
}

type Step = "loading" | "review" | "reconfirm" | "placing" | "done" | "error";

/**
 * Checkout = preview_order → the user's explicit "Place order" click → place_order with that
 * confirmation id. Above ₹2,000 (or above budget) a second, separate confirmation is required.
 */
export default function Checkout() {
  const { cart, checkoutOpen, setCheckoutOpen, refresh, bumpOrders } = useCart();
  const vegOf = (id: string) => cart?.items.find((c) => c.dish_id === id)?.veg_type;
  const toast = useToast();
  const [step, setStep] = useState<Step>("loading");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const res = await callTool<Preview>("preview_order");
    if (res.ok) {
      setPreview(res.data);
      setStep("review");
    } else {
      setErr(res.error.message);
      setStep("error");
    }
  }, []);

  useEffect(() => {
    if (!checkoutOpen) return;
    let cancelled = false;
    void callTool<Preview>("preview_order").then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setPreview(res.data);
        setStep("review");
      } else {
        setErr(res.error.message);
        setStep("error");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [checkoutOpen]);

  async function place(reconfirmed: boolean) {
    if (!preview) return;
    setStep("placing");
    const res = await callTool<{ order_id: string }>("place_order", { confirmation_id: preview.confirmation_id, user_reconfirmed: reconfirmed });
    if (res.ok) {
      setOrderId(res.data.order_id);
      setStep("done");
      bumpOrders();
      void refresh();
    } else if (res.error.code === "RECONFIRMATION_REQUIRED") {
      setStep("reconfirm");
    } else if (["CONFIRMATION_EXPIRED", "CART_CHANGED", "CONFIRMATION_USED"].includes(res.error.code)) {
      toast("Your cart changed or the preview expired, so here's a fresh one.", "info");
      setStep("loading");
      void load();
    } else {
      setErr(res.error.message);
      setStep("error");
    }
  }

  function close() {
    setCheckoutOpen(false);
    setTimeout(() => {
      setStep("loading");
      setPreview(null);
      setOrderId(null);
    }, 300);
  }

  return (
    <Modal open={checkoutOpen} onClose={close} label="Checkout" wide>
      <AnimatePresence mode="wait">
        {step === "loading" && (
          <motion.div key="l" className="space-y-3 p-6" exit={{ opacity: 0 }}>
            <div className="skeleton h-7 w-40 rounded-lg" />
            <div className="skeleton h-16 rounded-2xl" />
            <div className="skeleton h-16 rounded-2xl" />
            <div className="skeleton h-12 rounded-full" />
          </motion.div>
        )}

        {(step === "review" || step === "reconfirm" || step === "placing") && preview && (
          <motion.div key="r" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-brand">Review your order</div>
                <h3 className="font-display text-2xl font-bold">{preview.restaurant.name}</h3>
              </div>
              <button onClick={close} className="grid h-9 w-9 place-items-center rounded-full bg-surface-2" aria-label="Close">
                ✕
              </button>
            </div>
            <ul className="mt-4 space-y-2">
              {preview.items.map((i) => (
                <li key={i.dish_id} className="flex items-center gap-3 rounded-2xl bg-surface p-2 ring-1 ring-line">
                  <FoodImg name={i.name} width={120} className="h-11 w-11 shrink-0 rounded-xl" />
                  {vegOf(i.dish_id) && <VegMark type={vegOf(i.dish_id)!} size={12} />}
                  <span className="flex-1 truncate text-sm font-medium">
                    {i.name} <span className="text-muted">× {i.quantity}</span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums">₹{i.line_total}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-2xl bg-surface-2 p-3">
                <div className="text-xs text-muted">Arrives in</div>
                <div className="font-semibold">🛵 ~{preview.eta_minutes} min</div>
              </div>
              <div className="rounded-2xl bg-surface-2 p-3">
                <div className="text-xs text-muted">Pay on delivery</div>
                <div className="font-display text-xl font-extrabold">₹{preview.total}</div>
              </div>
              <div className="col-span-2 rounded-2xl bg-surface-2 p-3">
                <div className="text-xs text-muted">Delivering to</div>
                <div className="font-medium">📍 {preview.delivery_address}</div>
              </div>
            </div>

            {step === "reconfirm" || (preview.requires_reconfirmation && step !== "placing") ? (
              <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
                <div className="font-semibold">Big order: please confirm twice</div>
                <div className="mt-0.5 text-xs">{preview.reconfirmation_reason}. Genie and the app always ask again above ₹2,000.</div>
              </div>
            ) : null}

            <div className="mt-5 flex gap-2">
              <button className="btn-ghost" onClick={close} disabled={step === "placing"}>
                Not yet
              </button>
              {step === "reconfirm" ? (
                <button data-cursor="Sure?" className="btn flex-1 py-3 text-base" onClick={() => void place(true)}>
                  Yes, I&apos;m sure: place ₹{preview.total} order
                </button>
              ) : (
                <button
                  data-cursor="Order"
                  className="btn flex-1 py-3 text-base"
                  disabled={step === "placing"}
                  onClick={() => (preview.requires_reconfirmation ? setStep("reconfirm") : void place(false))}
                >
                  {step === "placing" ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> Placing…
                    </>
                  ) : (
                    <>Place order · ₹{preview.total}</>
                  )}
                </button>
              )}
            </div>
            <p className="mt-3 text-center text-[11px] text-muted">This preview is locked to your cart and expires in 10 minutes.</p>
          </motion.div>
        )}

        {step === "done" && orderId && (
          <motion.div key="d" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="relative overflow-hidden p-8 text-center">
            <Burst />
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 12, delay: 0.1 }} className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-veg text-4xl text-white shadow-lg">
              ✓
            </motion.div>
            <h3 className="mt-4 font-display text-3xl font-extrabold">Order placed!</h3>
            <p className="mt-1 text-sm text-muted">
              {preview?.restaurant.name} is on it. Arriving in about {preview?.eta_minutes} minutes.
            </p>
            <div className="mt-6 flex justify-center gap-2">
              <button className="btn-ghost" onClick={close}>
                Keep browsing
              </button>
              <Link href={`/orders?highlight=${orderId}`} className="btn" onClick={close}>
                Track order 🛵
              </Link>
            </div>
          </motion.div>
        )}

        {step === "error" && (
          <motion.div key="e" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-8 text-center">
            <div className="text-5xl">🙈</div>
            <h3 className="mt-3 font-display text-xl font-bold">Can&apos;t place this order</h3>
            <p className="mt-2 text-sm text-muted">{err}</p>
            <button className="btn mt-5" onClick={close}>
              Back to cart
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  );
}

/** Little celebratory burst of food emoji. */
function Burst() {
  const items = ["🍛", "🥟", "🍕", "🌶", "🍜", "🥗", "🍮", "✨", "🎉", "🥘", "🧆", "🍢"];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {items.map((e, i) => {
        const a = (i / items.length) * Math.PI * 2;
        return (
          <motion.span
            key={i}
            className="absolute left-1/2 top-[30%] text-2xl"
            initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
            animate={{ x: Math.cos(a) * 180, y: Math.sin(a) * 120 + 60, opacity: 0, scale: 1.2, rotate: i * 40 }}
            transition={{ duration: 1.4, ease: "easeOut", delay: 0.15 }}
          >
            {e}
          </motion.span>
        );
      })}
    </div>
  );
}
