"use client";

import { useEffect, useState } from "react";
import type { OrderData } from "./types";

const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
const LABEL: Record<string, string> = {
  PLACED: "Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Preparing",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

/** G3: live order status pushed from the server over SSE. */
export default function OrderTracker({ orderId, initial }: { orderId: string; initial?: Partial<OrderData> }) {
  const [order, setOrder] = useState<Partial<OrderData> | undefined>(initial);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const es = new EventSource(`/api/orders/${encodeURIComponent(orderId)}/stream`);
    es.addEventListener("open", () => setLive(true));
    es.addEventListener("status", (e) => setOrder(JSON.parse((e as MessageEvent).data)));
    es.addEventListener("error", () => {
      setLive(false);
      // The server closes the stream once the order is delivered/cancelled; EventSource would reconnect, so stop.
      setOrder((o) => {
        if (o?.status === "DELIVERED" || o?.status === "CANCELLED") es.close();
        return o;
      });
    });
    return () => es.close();
  }, [orderId]);

  const status = order?.status ?? "PLACED";
  const idx = STEPS.indexOf(status as (typeof STEPS)[number]);
  const cancelled = status === "CANCELLED";

  return (
    <div className="card p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="font-medium">
          Order <span className="font-mono text-xs">{orderId}</span>
        </div>
        <span className={`text-xs ${live ? "text-emerald-600" : "text-muted"}`}>{live ? "● live" : "○"}</span>
      </div>
      {order?.restaurant?.name && (
        <div className="text-muted text-xs mt-0.5">
          {order.restaurant.name} · ₹{order.total}
          {!cancelled && status !== "DELIVERED" && order.eta_remaining_minutes !== undefined && ` · ~${order.eta_remaining_minutes} min`}
        </div>
      )}
      {cancelled ? (
        <div className="mt-2 text-red-600 font-medium">Cancelled</div>
      ) : (
        <ol className="mt-3 grid grid-cols-5 gap-1">
          {STEPS.map((s, i) => (
            <li key={s} className="flex flex-col items-center gap-1">
              <span className={`h-1.5 w-full rounded-full ${i <= idx ? "bg-brand" : "bg-line"}`} />
              <span className={`text-[10px] leading-tight text-center ${i === idx ? "text-foreground font-medium" : "text-muted"}`}>
                {LABEL[s]}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
