/**
 * Order-status simulator. Status is a pure function of (placedAt, now, prep, eta),
 * so it works on serverless hosts with no background workers, and tests are deterministic.
 *
 * Timeline in *simulated* minutes after placing:
 *   PLACED → ACCEPTED (1) → PREPARING (2) → OUT_FOR_DELIVERY (2 + prep) → DELIVERED (eta, at least 3 + prep)
 * SIM_SECONDS_PER_MINUTE controls how fast simulated time runs (default 5 real seconds per minute).
 */
export const STATUSES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type OrderStatus = (typeof STATUSES)[number] | "CANCELLED";

/** Cancelling is allowed until the rider has picked the food up. */
export const CANCELLABLE: readonly OrderStatus[] = ["PLACED", "ACCEPTED", "PREPARING"];

export function secondsPerSimMinute(): number {
  const v = Number(process.env.SIM_SECONDS_PER_MINUTE);
  return Number.isFinite(v) && v > 0 ? v : 5;
}

export function timeline(prepMinutes: number, etaMinutes: number) {
  const delivered = Math.max(etaMinutes, prepMinutes + 3);
  return [
    { status: "PLACED" as const, at_min: 0 },
    { status: "ACCEPTED" as const, at_min: 1 },
    { status: "PREPARING" as const, at_min: 2 },
    { status: "OUT_FOR_DELIVERY" as const, at_min: 2 + prepMinutes },
    { status: "DELIVERED" as const, at_min: delivered },
  ];
}

export function simulate(
  order: { placedAt: Date; prepMinutes: number; etaMinutes: number; cancelledAt: Date | null },
  now: Date = new Date(),
) {
  const spm = secondsPerSimMinute();
  const steps = timeline(order.prepMinutes, order.etaMinutes).map((s) => ({
    ...s,
    at: new Date(order.placedAt.getTime() + s.at_min * spm * 1000),
  }));
  const cutoff = order.cancelledAt && order.cancelledAt < now ? order.cancelledAt : now;
  const reached = steps.filter((s) => s.at <= cutoff);
  const current = reached[reached.length - 1] ?? steps[0];
  const status: OrderStatus = order.cancelledAt ? "CANCELLED" : current.status;
  const delivered = steps[steps.length - 1];
  const remainingSimMin =
    status === "DELIVERED" || status === "CANCELLED"
      ? 0
      : Math.max(0, Math.ceil((delivered.at.getTime() - now.getTime()) / (spm * 1000)));
  return {
    status,
    eta_remaining_minutes: remainingSimMin,
    expected_delivery_at: delivered.at.toISOString(),
    history: [
      ...reached.map((s) => ({ status: s.status as OrderStatus, at: s.at.toISOString() })),
      ...(order.cancelledAt ? [{ status: "CANCELLED" as OrderStatus, at: order.cancelledAt.toISOString() }] : []),
    ],
    next:
      status === "CANCELLED" || status === "DELIVERED"
        ? null
        : (() => {
            const n = steps.find((s) => s.at > now);
            return n ? { status: n.status, at: n.at.toISOString() } : null;
          })(),
  };
}
