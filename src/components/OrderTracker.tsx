"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import type { OrderData } from "./types";

const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
const LABEL: Record<string, { t: string; e: string }> = {
  PLACED: { t: "Placed", e: "🧾" },
  ACCEPTED: { t: "Accepted", e: "👍" },
  PREPARING: { t: "Cooking", e: "👨‍🍳" },
  OUT_FOR_DELIVERY: { t: "On the way", e: "🛵" },
  DELIVERED: { t: "Delivered", e: "🎉" },
  CANCELLED: { t: "Cancelled", e: "✖️" },
};

/** Live order status pushed from the server over SSE (G3). */
export function useLiveOrder(orderId: string, initial?: Partial<OrderData>) {
  const [order, setOrder] = useState<Partial<OrderData> | undefined>(initial);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const es = new EventSource(`/api/orders/${encodeURIComponent(orderId)}/stream`);
    es.addEventListener("open", () => setLive(true));
    es.addEventListener("status", (e) => setOrder(JSON.parse((e as MessageEvent).data)));
    es.addEventListener("error", () => {
      setLive(false);
      // The server closes the stream once the order is final; stop EventSource from reconnecting.
      setOrder((o) => {
        if (o?.status === "DELIVERED" || o?.status === "CANCELLED") es.close();
        return o;
      });
    });
    return () => es.close();
  }, [orderId]);
  return { order, setOrder, live };
}

export function Progress({ status }: { status: string }) {
  const idx = STEPS.indexOf(status as (typeof STEPS)[number]);
  const pct = Math.max(0, idx) / (STEPS.length - 1);
  return (
    <div>
      <div className="relative mx-3 mt-6 h-2 rounded-full bg-line">
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-brand to-brand-2" initial={false} animate={{ width: `${pct * 100}%` }} transition={{ type: "spring", stiffness: 60, damping: 18 }} />
        <motion.div className="absolute -top-6 text-2xl" initial={false} animate={{ left: `calc(${pct * 100}% - 14px)` }} transition={{ type: "spring", stiffness: 60, damping: 18 }}>
          <motion.span className="inline-block" animate={status === "OUT_FOR_DELIVERY" ? { y: [0, -3, 0], rotate: [0, -3, 0] } : {}} transition={{ repeat: Infinity, duration: 0.6 }}>
            {status === "DELIVERED" ? "🎉" : "🛵"}
          </motion.span>
        </motion.div>
      </div>
      <ol className="mt-3 grid grid-cols-5 gap-1">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-col items-center gap-0.5 text-center">
            <span className={`text-base transition ${i <= idx ? "" : "opacity-30 grayscale"}`}>{LABEL[s].e}</span>
            <span className={`text-[10px] leading-tight ${i === idx ? "font-bold text-foreground" : "text-muted"}`}>{LABEL[s].t}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Compact live tracker used inside the Genie chat. */
export default function OrderTracker({ orderId, initial }: { orderId: string; initial?: Partial<OrderData> }) {
  const { order, live } = useLiveOrder(orderId, initial);
  const status = order?.status ?? "PLACED";
  const cancelled = status === "CANCELLED";
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border border-line bg-surface p-4 text-sm shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-semibold">{order?.restaurant?.name ?? "Your order"}</div>
          <div className="text-xs text-muted">
            {order?.total !== undefined && `₹${order.total} · `}
            {cancelled ? "Cancelled" : status === "DELIVERED" ? "Delivered. Enjoy!" : order?.eta_remaining_minutes !== undefined ? `arriving in ~${order.eta_remaining_minutes} min` : LABEL[status]?.t}
          </div>
        </div>
        <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${live ? "bg-veg/10 text-veg" : "bg-surface-2 text-muted"}`}>
          {live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-veg" />}
          {live ? "LIVE" : "—"}
        </span>
      </div>
      {cancelled ? <div className="mt-2 font-semibold text-nonveg">This order was cancelled.</div> : <Progress status={status} />}
    </motion.div>
  );
}
