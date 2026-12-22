"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useToast } from "../ui/Toast";
import type { CartData } from "../types";

export type ToolResponse<T = Record<string, unknown>> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

/** Runs one of the commerce tools for the signed-in user (same guardrails as MCP and Genie). */
export async function callTool<T = Record<string, unknown>>(name: string, input: Record<string, unknown> = {}): Promise<ToolResponse<T>> {
  try {
    const r = await fetch(`/api/tools/${name}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
    if (r.status === 401) return { ok: false, error: { code: "UNAUTHENTICATED", message: "Please log in again." } };
    return (await r.json()) as ToolResponse<T>;
  } catch {
    return { ok: false, error: { code: "NETWORK", message: "Network problem. Check your connection and try again." } };
  }
}

interface PendingSwap {
  dishId: string;
  name: string;
  quantity: number;
  message: string;
}

interface CartApi {
  cart: CartData | null;
  open: boolean;
  setOpen: (v: boolean) => void;
  checkoutOpen: boolean;
  setCheckoutOpen: (v: boolean) => void;
  refresh: () => Promise<void>;
  add: (dishId: string, name: string, quantity?: number) => Promise<boolean>;
  setQty: (dishId: string, quantity: number) => Promise<void>;
  qtyOf: (dishId: string) => number;
  busyId: string | null;
  pendingSwap: PendingSwap | null;
  resolveSwap: (accept: boolean) => Promise<void>;
  /** Bumped when an order is placed, so order lists can refresh. */
  orderTick: number;
  bumpOrders: () => void;
}

const Ctx = createContext<CartApi | null>(null);

export function useCart(): CartApi {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart outside CartProvider");
  return c;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [cart, setCart] = useState<CartData | null>(null);
  const [open, setOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingSwap, setPendingSwap] = useState<PendingSwap | null>(null);
  const [orderTick, setOrderTick] = useState(0);

  const refresh = useCallback(async () => {
    const r = await fetch("/api/cart", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setCart((await r.json()) as CartData);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/cart", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((c: CartData | null) => c && !cancelled && setCart(c))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const add = useCallback(
    async (dishId: string, name: string, quantity = 1, replace = false) => {
      setBusyId(dishId);
      const res = await callTool<{ cart: CartData }>("add_to_cart", { dish_id: dishId, quantity, replace_cart: replace });
      setBusyId(null);
      if (res.ok) {
        setCart(res.data.cart);
        toast(`${name} added to your cart`);
        return true;
      }
      if (res.error.code === "DIFFERENT_RESTAURANT") {
        setPendingSwap({ dishId, name, quantity, message: res.error.message });
        return false;
      }
      toast(res.error.message, "error");
      return false;
    },
    [toast],
  );

  const setQty = useCallback(
    async (dishId: string, quantity: number) => {
      setBusyId(dishId);
      const res = await callTool<{ cart: CartData }>("update_cart_item", { dish_id: dishId, quantity });
      setBusyId(null);
      if (res.ok) setCart(res.data.cart);
      else toast(res.error.message, "error");
    },
    [toast],
  );

  const resolveSwap = useCallback(
    async (accept: boolean) => {
      const p = pendingSwap;
      setPendingSwap(null);
      if (accept && p) await add(p.dishId, p.name, p.quantity, true);
    },
    [pendingSwap, add],
  );

  const qtyOf = useCallback((dishId: string) => cart?.items.find((i) => i.dish_id === dishId)?.quantity ?? 0, [cart]);

  const value = useMemo<CartApi>(
    () => ({
      cart,
      open,
      setOpen,
      checkoutOpen,
      setCheckoutOpen,
      refresh,
      add: (d, n, q) => add(d, n, q),
      setQty,
      qtyOf,
      busyId,
      pendingSwap,
      resolveSwap,
      orderTick,
      bumpOrders: () => setOrderTick((t) => t + 1),
    }),
    [cart, open, checkoutOpen, refresh, add, setQty, qtyOf, busyId, pendingSwap, resolveSwap, orderTick],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
