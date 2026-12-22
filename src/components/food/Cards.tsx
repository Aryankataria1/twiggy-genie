"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { restaurantImage } from "@/lib/food-images";
import QtyButton from "../cart/QtyButton";
import { Tilt, rise } from "../fx/Motion";
import { ALLERGEN_LABEL, FoodImg, Rating, Spice, VegMark } from "../ui/Food";

export interface DishLite {
  id: string;
  name: string;
  price: number;
  veg_type: string;
  spice_level: number;
  rating: number;
  eta_minutes?: number;
  allergens?: string[];
  jain_friendly?: boolean;
  safe_for_you?: boolean;
  unsafe_reasons?: string[];
}

export interface RestaurantLite {
  id: string;
  name: string;
  cuisine: string;
  rating: number;
  distance_km: number;
  is_open: boolean;
  fastest_eta_minutes?: number;
  cheapest_matching_price?: number;
  matching_dishes?: DishLite[];
  matching_dish_count?: number;
}

export function RestaurantCard({ r, index = 0 }: { r: RestaurantLite; index?: number }) {
  const dishes = r.matching_dishes ?? [];
  const cover = restaurantImage(r.cuisine, dishes.map((d) => d.name));
  return (
    <motion.div variants={rise} custom={index}>
      <Tilt max={5} className="h-full">
        <Link
          href={`/restaurants/${r.id}`}
          data-cursor="Open"
          className={`spotlight group block h-full overflow-hidden rounded-[28px] border border-line bg-surface transition-shadow hover:shadow-[0_24px_60px_-24px_rgb(120_60_20/0.45)] ${r.is_open ? "" : "opacity-70 grayscale-[0.6]"}`}
        >
          <div className="relative">
            <FoodImg image={cover} cuisine={r.cuisine} width={640} className="aspect-[16/10] transition duration-700 group-hover:scale-[1.06]" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/0 to-transparent" />
            {r.cheapest_matching_price !== undefined && (
              <div className="absolute bottom-3 left-3 font-display text-xl font-extrabold text-white drop-shadow">from ₹{r.cheapest_matching_price}</div>
            )}
            <div className="absolute right-3 top-3 flex gap-1.5">
              {!r.is_open && <span className="rounded-full bg-night/90 px-2.5 py-1 text-[11px] font-bold text-white">Closed now</span>}
              {r.fastest_eta_minutes !== undefined && r.is_open && (
                <span className="rounded-full bg-surface/90 px-2.5 py-1 text-[11px] font-bold text-foreground backdrop-blur">🛵 {r.fastest_eta_minutes} min</span>
              )}
            </div>
          </div>
          <div className="p-4">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-display text-lg font-bold">{r.name}</h3>
                <p className="text-xs text-muted">
                  {r.cuisine} · {r.distance_km} km
                  {r.matching_dish_count ? ` · ${r.matching_dish_count} picks for you` : ""}
                </p>
              </div>
              <Rating value={r.rating} />
            </div>
            {dishes.length > 0 && (
              <div className="mt-3 flex items-center gap-1.5">
                {dishes.slice(0, 3).map((d) => (
                  <span key={d.id} className="flex min-w-0 items-center gap-1 rounded-full bg-surface-2 py-0.5 pl-0.5 pr-2 text-[11px] font-medium">
                    <FoodImg name={d.name} width={60} className="h-5 w-5 shrink-0 rounded-full" />
                    <span className="truncate">{d.name.replace(/\s*\((Regular|Large|Combo|Special)\)/, "")}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </Link>
      </Tilt>
    </motion.div>
  );
}

/** Menu row: photo, details, ADD stepper. Unsafe dishes show why and can't be added. */
export function DishRow({ d, closed = false }: { d: DishLite; closed?: boolean }) {
  const unsafe = d.safe_for_you === false;
  return (
    <motion.div variants={rise} className={`spotlight flex gap-4 rounded-3xl border border-line bg-surface p-3 sm:p-4 ${unsafe ? "opacity-60" : ""}`}>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <VegMark type={d.veg_type} />
          {d.jain_friendly && <span className="rounded-full bg-veg/10 px-2 py-0.5 text-[10px] font-bold text-veg">JAIN</span>}
          {d.rating >= 4.6 && <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-bold text-brand-ink">★ BESTSELLER</span>}
        </div>
        <h4 className="mt-1 font-semibold leading-snug">{d.name}</h4>
        <div className="mt-0.5 font-display text-lg font-bold">₹{d.price}</div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <Rating value={d.rating} />
          <Spice level={d.spice_level} />
          {d.eta_minutes !== undefined && <span>🛵 {d.eta_minutes} min</span>}
        </div>
        {d.allergens && d.allergens.length > 0 && (
          <div className="mt-2 text-[11px] text-muted">Contains: {d.allergens.map((a) => ALLERGEN_LABEL[a] ?? a).join(", ")}</div>
        )}
        {unsafe && <div className="mt-1.5 text-xs font-semibold text-nonveg">🛡 {d.unsafe_reasons?.join("; ") ?? "Not suitable for your profile"}</div>}
      </div>
      <div className="relative flex w-28 shrink-0 flex-col items-center sm:w-36">
        <FoodImg name={d.name} width={320} className="aspect-square w-full rounded-2xl" />
        <div className="-mt-5">
          <QtyButton dishId={d.id} name={d.name} disabled={unsafe || closed} reason={closed ? "Restaurant is closed" : d.unsafe_reasons?.join("; ")} />
        </div>
      </div>
    </motion.div>
  );
}

/** Compact dish card for horizontal carousels (chat results, picks). */
export function DishTile({ d, restaurant, restaurantId }: { d: DishLite; restaurant?: string; restaurantId?: string }) {
  const unsafe = d.safe_for_you === false;
  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className="spotlight w-48 shrink-0 snap-start overflow-hidden rounded-3xl border border-line bg-surface shadow-sm sm:w-52"
    >
      <div className="relative">
        <FoodImg name={d.name} width={420} className="aspect-[4/3]" />
        <span className="absolute left-2 top-2 rounded-md bg-surface/90 p-1">
          <VegMark type={d.veg_type} size={12} />
        </span>
        <span className="absolute right-2 top-2">
          <Rating value={d.rating} />
        </span>
      </div>
      <div className="p-3">
        <div className="truncate text-sm font-semibold" title={d.name}>
          {d.name}
        </div>
        {restaurant &&
          (restaurantId ? (
            <Link href={`/restaurants/${restaurantId}`} className="block truncate text-[11px] text-muted hover:text-brand">
              {restaurant}
            </Link>
          ) : (
            <div className="truncate text-[11px] text-muted">{restaurant}</div>
          ))}
        <div className="mt-1 flex items-center justify-between text-xs">
          <span className="font-display text-base font-bold">₹{d.price}</span>
          {d.eta_minutes !== undefined && <span className="text-muted">🛵 {d.eta_minutes}m</span>}
        </div>
        <div className="mt-2">
          <QtyButton dishId={d.id} name={d.name} size="sm" disabled={unsafe} reason={d.unsafe_reasons?.join("; ")} />
        </div>
      </div>
    </motion.div>
  );
}
