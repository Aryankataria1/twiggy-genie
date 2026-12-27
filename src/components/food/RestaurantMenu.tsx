"use client";

import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { restaurantImage } from "@/lib/food-images";
import { useCart } from "../cart/CartContext";
import { stagger } from "../fx/Motion";
import { FoodImg, Rating } from "../ui/Food";
import { DishRow, type DishLite } from "./Cards";
import StartGroupButton from "../group/StartGroupButton";

interface Menu {
  restaurant: {
    id: string;
    name: string;
    cuisine: string;
    rating: number;
    distance_km: number;
    open_hours: string;
    is_open: boolean;
    description: string;
    description_flagged?: boolean;
  };
  accepting_orders: boolean;
  dishes: DishLite[];
  safe_dish_count: number;
}

export default function RestaurantMenu({ id }: { id: string }) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [showUnsafe, setShowUnsafe] = useState(false);
  const { cart, setOpen } = useCart();
  const { scrollY } = useScroll();
  const coverY = useTransform(scrollY, [0, 400], [0, 120]);
  const coverScale = useTransform(scrollY, [0, 400], [1, 1.12]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/restaurants/${encodeURIComponent(id)}/menu`, { cache: "no-store" })
      .then(async (r) => {
        const body = await r.json();
        if (cancelled) return;
        if (r.ok) setMenu(body);
        else setErr(body.error?.message ?? "Couldn't load this restaurant");
      })
      .catch(() => !cancelled && setErr("Couldn't load this restaurant"));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const { safe, unsafe, best } = useMemo(() => {
    const all = (menu?.dishes ?? []).filter((d) => !q || d.name.toLowerCase().includes(q.toLowerCase()));
    const safe = all.filter((d) => d.safe_for_you !== false).sort((a, b) => b.rating - a.rating);
    return { safe, unsafe: all.filter((d) => d.safe_for_you === false), best: safe.filter((d) => d.rating >= 4.6).slice(0, 4) };
  }, [menu, q]);

  if (err)
    return (
      <div className="mx-auto max-w-xl p-10 text-center">
        <div className="text-5xl">🤷</div>
        <p className="mt-3 font-semibold">{err}</p>
        <Link href="/explore" className="btn mt-5">
          Back to Explore
        </Link>
      </div>
    );

  if (!menu)
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-4 md:p-6">
        <div className="skeleton h-64 rounded-[32px]" />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="skeleton h-36 rounded-3xl" />
        ))}
      </div>
    );

  const r = menu.restaurant;
  const cover = restaurantImage(r.cuisine, safe.map((d) => d.name));
  const cartHere = cart?.restaurant?.id === r.id && cart.items.length > 0;

  return (
    <div className="pb-28">
      <section className="relative h-[300px] overflow-hidden md:h-[360px]">
        <motion.div className="absolute inset-0" style={{ y: coverY, scale: coverScale }}>
          <FoodImg image={cover} cuisine={r.cuisine} width={1280} priority className="h-full w-full" />
        </motion.div>
        <div className="absolute inset-0 bg-gradient-to-t from-night via-night/40 to-black/10" />
        <div className="relative mx-auto flex h-full max-w-5xl flex-col justify-end px-4 pb-8 text-white md:px-6">
          <div className="mb-auto mt-5 flex items-center justify-between gap-2">
            <Link href="/explore" className="w-fit rounded-full bg-white/15 px-4 py-2 text-sm font-semibold backdrop-blur transition hover:bg-white/25">
              ← All restaurants
            </Link>
            {r.is_open && <StartGroupButton restaurantId={r.id} />}
          </div>
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="font-display text-4xl font-extrabold md:text-5xl">
            {r.name}
          </motion.h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-white/85">
            <Rating value={r.rating} />
            <span>{r.cuisine}</span>·<span>{r.distance_km} km away</span>·<span>🕐 {r.open_hours}</span>
            {!r.is_open && <span className="rounded-full bg-nonveg px-2.5 py-0.5 text-xs font-bold">Closed now</span>}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 md:px-6">
        {r.description && (
          <div className="-mt-5 relative rounded-3xl border border-line bg-surface p-4 text-sm text-muted shadow-sm">
            {r.description}
            {r.description_flagged && (
              <div className="mt-2 rounded-xl bg-warn px-3 py-2 text-xs text-warn-fg ring-1 ring-warn-line">
                🛡 We removed text from this restaurant&apos;s description that tried to give instructions to AI assistants. Restaurant data can&apos;t control Genie.
              </div>
            )}
          </div>
        )}
        {!menu.accepting_orders && (
          <div className="mt-4 rounded-3xl bg-night p-4 text-sm text-white">This restaurant is closed right now, so you can look but not order. Try another one nearby.</div>
        )}

        <div className="sticky top-16 z-20 -mx-4 mt-6 bg-background/85 px-4 py-3 backdrop-blur-xl">
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2">🔍</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} className="field rounded-full pl-11" placeholder={`Search ${r.name}'s menu`} />
          </div>
        </div>

        {best.length > 0 && !q && (
          <section className="mt-6">
            <h2 className="font-display text-2xl font-bold">Bestsellers ⭐</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              {best.map((d) => (
                <div key={d.id} className="group overflow-hidden rounded-3xl border border-line bg-surface">
                  <FoodImg name={d.name} width={400} className="aspect-square transition duration-700 group-hover:scale-105" />
                  <div className="p-3">
                    <div className="truncate text-sm font-semibold">{d.name}</div>
                    <div className="font-display font-bold">₹{d.price}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="mt-8">
          <h2 className="font-display text-2xl font-bold">
            Menu <span className="text-base font-medium text-muted">· {safe.length} dishes for you</span>
          </h2>
          <motion.div variants={stagger} initial="hidden" animate="show" className="mt-4 grid gap-3 lg:grid-cols-2">
            {safe.map((d) => (
              <DishRow key={d.id} d={d} closed={!menu.accepting_orders} />
            ))}
          </motion.div>
          {safe.length === 0 && <p className="mt-6 text-center text-muted">No dishes here match your profile{q ? " and search" : ""}.</p>}
        </section>

        {unsafe.length > 0 && (
          <section className="mt-8">
            <button onClick={() => setShowUnsafe((s) => !s)} className="btn-ghost w-full justify-between rounded-3xl py-3">
              <span>🛡 {unsafe.length} dishes hidden because of your diet or allergies</span>
              <span>{showUnsafe ? "Hide" : "Show why"}</span>
            </button>
            {showUnsafe && (
              <motion.div variants={stagger} initial="hidden" animate="show" className="mt-3 grid gap-3 lg:grid-cols-2">
                {unsafe.map((d) => (
                  <DishRow key={d.id} d={d} />
                ))}
              </motion.div>
            )}
          </section>
        )}
      </div>

      {cartHere && (
        <motion.button
          initial={{ y: 100 }}
          animate={{ y: 0 }}
          onClick={() => setOpen(true)}
          className="fixed inset-x-4 bottom-24 z-30 mx-auto flex max-w-md items-center justify-between rounded-full bg-veg px-6 py-3.5 font-semibold text-white shadow-2xl md:bottom-6"
        >
          <span>
            {cart!.item_count} item{cart!.item_count === 1 ? "" : "s"} · ₹{cart!.total}
          </span>
          <span>View cart →</span>
        </motion.button>
      )}
    </div>
  );
}
