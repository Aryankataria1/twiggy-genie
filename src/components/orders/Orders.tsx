"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { callTool, useCart } from "../cart/CartContext";
import { rise, stagger } from "../fx/Motion";
import { Progress, useLiveOrder } from "../OrderTracker";
import type { OrderData } from "../types";
import { FoodImg } from "../ui/Food";
import { useToast } from "../ui/Toast";

export default function Orders({ highlight }: { highlight?: string }) {
  const { orderTick } = useCart();
  const [orders, setOrders] = useState<OrderData[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/orders", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { orders: [] }))
      .then((d) => !cancelled && setOrders(d.orders))
      .catch(() => !cancelled && setOrders([]));
    return () => {
      cancelled = true;
    };
  }, [orderTick]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <h1 className="font-display text-4xl font-extrabold">Your orders</h1>
      <p className="mt-1 text-muted">Live status updates by themselves, no refresh needed.</p>

      {orders === null ? (
        <div className="mt-6 space-y-4">
          {[0, 1].map((i) => (
            <div key={i} className="skeleton h-44 rounded-3xl" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-10 rounded-[28px] border border-dashed border-line p-12 text-center">
          <div className="text-6xl">🥡</div>
          <div className="mt-3 font-display text-xl font-bold">No orders yet</div>
          <p className="mt-1 text-sm text-muted">Your first meal is one message away.</p>
          <div className="mt-5 flex justify-center gap-2">
            <Link href="/explore" className="btn-ghost">
              Browse
            </Link>
            <Link href="/" className="btn">
              Ask Genie ✨
            </Link>
          </div>
        </div>
      ) : (
        <motion.ul variants={stagger} initial="hidden" animate="show" className="mt-6 space-y-4">
          {orders.map((o) => (
            <OrderCard key={o.order_id} initial={o} highlight={o.order_id === highlight} />
          ))}
        </motion.ul>
      )}
    </div>
  );
}

const ACTIVE = new Set(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY"]);

function OrderCard({ initial, highlight }: { initial: OrderData; highlight: boolean }) {
  const active = ACTIVE.has(initial.status);
  return active ? <LiveCard initial={initial} highlight={highlight} /> : <Card order={initial} highlight={highlight} />;
}

function LiveCard({ initial, highlight }: { initial: OrderData; highlight: boolean }) {
  const { order, setOrder, live } = useLiveOrder(initial.order_id, initial);
  return <Card order={{ ...initial, ...order } as OrderData} live={live} highlight={highlight} onCancelled={(o) => setOrder(o)} />;
}

function Card({ order, live, highlight, onCancelled }: { order: OrderData; live?: boolean; highlight: boolean; onCancelled?: (o: OrderData) => void }) {
  const toast = useToast();
  const { add, setOpen } = useCart();
  const [busy, setBusy] = useState(false);
  const status = order.status;
  const placed = new Date(order.placed_at);

  async function cancel() {
    if (!confirm("Cancel this order?")) return;
    setBusy(true);
    const res = await callTool<OrderData>("cancel_order", { order_id: order.order_id });
    setBusy(false);
    if (res.ok) {
      toast("Order cancelled");
      onCancelled?.(res.data);
    } else toast(res.error.message, "error");
  }

  async function reorder() {
    setBusy(true);
    let ok = true;
    for (const i of order.items) ok = (await add(i.dish_id, i.name, i.quantity)) && ok;
    setBusy(false);
    if (ok) setOpen(true);
  }

  return (
    <motion.li
      variants={rise}
      className={`overflow-hidden rounded-[28px] border bg-surface ${highlight ? "border-brand shadow-[0_0_0_4px_rgb(255_90_31/0.15)]" : "border-line"}`}
    >
      <div className="flex items-center gap-3 p-4">
        <FoodImg name={order.items[0]?.name} width={160} className="h-14 w-14 shrink-0 rounded-2xl" />
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-lg font-bold">{order.restaurant.name}</div>
          <div className="text-xs text-muted">
            {placed.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · ₹{order.total}
          </div>
        </div>
        {live ? (
          <span className="flex items-center gap-1 rounded-full bg-veg/10 px-2.5 py-1 text-[11px] font-bold text-veg">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-veg" /> LIVE
          </span>
        ) : (
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${status === "CANCELLED" ? "bg-red-50 text-nonveg" : "bg-surface-2 text-muted"}`}>
            {status === "CANCELLED" ? "Cancelled" : status === "DELIVERED" ? "Delivered" : status}
          </span>
        )}
      </div>
      <div className="px-4 pb-1 text-sm text-muted">{order.items.map((i) => `${i.name} × ${i.quantity}`).join(" · ")}</div>
      {status !== "CANCELLED" && (
        <div className="px-4 pb-2">
          <Progress status={status} />
          {ACTIVE.has(status) && order.eta_remaining_minutes !== undefined && (
            <div className="mt-2 text-center text-sm font-semibold">Arriving in about {order.eta_remaining_minutes} min</div>
          )}
        </div>
      )}
      <div className="flex gap-2 border-t border-line bg-surface-2/40 px-4 py-3">
        {order.can_cancel && (
          <button className="btn-ghost text-nonveg" disabled={busy} onClick={cancel}>
            Cancel order
          </button>
        )}
        <button className="btn-ghost ml-auto" disabled={busy} onClick={reorder} data-cursor="Again">
          🔁 Order again
        </button>
      </div>
    </motion.li>
  );
}
