"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { CUISINES, CUISINE_EMOJI } from "@/lib/food-images";
import { stagger } from "../fx/Motion";
import type { Profile } from "../types";
import { FoodImg } from "../ui/Food";
import { DishTile, RestaurantCard, type RestaurantLite } from "./Cards";
import { useWeather } from "../WeatherTip";

const FILTERS = [
  { k: "fast", l: "⚡ Under 30 min" },
  { k: "cheap", l: "💸 Under ₹200" },
  { k: "top", l: "⭐ Rated 4.3+" },
  { k: "spicy", l: "🌶 Spicy" },
  { k: "mild", l: "😌 Mild" },
] as const;
const SORTS = [
  { k: "relevance", l: "Recommended" },
  { k: "rating", l: "Top rated" },
  { k: "eta", l: "Fastest" },
  { k: "price", l: "Cheapest" },
] as const;

type Key = (typeof FILTERS)[number]["k"];

function greeting(h: number) {
  if (h < 5) return "Late-night cravings";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default function Explore({ profile }: { profile: Profile }) {
  const [query, setQuery] = useState("");
  const weather = useWeather();
  const [debounced, setDebounced] = useState("");
  const [cuisine, setCuisine] = useState<string | null>(null);
  const [filters, setFilters] = useState<Set<Key>>(new Set());
  const [sort, setSort] = useState<(typeof SORTS)[number]["k"]>("relevance");
  const [data, setData] = useState<{ restaurants: RestaurantLite[]; hidden_unsafe_dishes: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [hour] = useState(() => new Date().getHours());

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  const params = useMemo(() => {
    const p = new URLSearchParams({ limit: "20", include_closed: "true", sort });
    if (debounced.trim()) p.set("query", debounced.trim());
    if (cuisine) p.set("cuisine", cuisine);
    if (filters.has("fast")) p.set("max_eta_minutes", "30");
    if (filters.has("cheap")) p.set("max_price", "200");
    if (filters.has("top")) p.set("min_rating", "4.3");
    if (filters.has("spicy")) p.set("min_spice", "3");
    if (filters.has("mild")) p.set("max_spice", "2");
    return p.toString();
  }, [debounced, cuisine, filters, sort]);

  useEffect(() => {
    let cancelled = false;
    const ctrl = new AbortController();
    fetch(`/api/restaurants?${params}`, { signal: ctrl.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setLoading(false);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, [params]);

  const open = (data?.restaurants ?? []).filter((r) => r.is_open);
  const closed = (data?.restaurants ?? []).filter((r) => !r.is_open);
  const picks = open
    .flatMap((r) => (r.matching_dishes ?? []).slice(0, 1).map((d) => ({ d, r })))
    .sort((a, b) => b.d.rating - a.d.rating)
    .slice(0, 10);

  const toggle = (k: Key) => {
    setLoading(true);
    setFilters((f) => {
      const n = new Set(f);
      if (n.has(k)) n.delete(k);
      else {
        n.add(k);
        if (k === "spicy") n.delete("mild");
        if (k === "mild") n.delete("spicy");
      }
      return n;
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 md:px-6">
      {/* header */}
      <section className="grain relative overflow-hidden rounded-[32px] bg-night px-6 py-8 text-white md:px-10 md:py-12">
        <div className="pointer-events-none absolute -right-10 -top-10 h-64 w-64 rounded-full bg-brand/40 blur-3xl" />
        <div className="pointer-events-none absolute right-6 top-1/2 hidden -translate-y-1/2 gap-3 lg:flex">
          {["Hyderabadi Chicken Biryani", "Masala Dosa", "Pav Bhaji"].map((d, i) => (
            <motion.div key={d} initial={{ opacity: 0, y: 30, rotate: 0 }} animate={{ opacity: 1, y: i === 1 ? -16 : 8, rotate: (i - 1) * 6 }} transition={{ delay: 0.1 * i, type: "spring" }}>
              <FoodImg name={d} width={300} priority className="h-36 w-28 rounded-3xl ring-4 ring-white/10 xl:h-44 xl:w-36" />
            </motion.div>
          ))}
        </div>
        <div className="relative max-w-xl">
          <div className="text-sm text-white/60">
            {greeting(hour)}
            {profile.name ? `, ${profile.name.split(" ")[0]}` : ""} · 📍 {profile.city}
          </div>
          <h1 className="mt-1 font-display text-3xl font-extrabold md:text-5xl">
            What would you like <span className="text-gradient">to eat?</span>
          </h1>
          <div className="relative mt-6">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg">🔍</span>
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLoading(true);
              }}
              placeholder="Search biryani, dosa, paneer…"
              className="w-full rounded-full border border-white/10 bg-surface py-4 pl-12 pr-4 text-base text-foreground shadow-xl outline-none ring-brand/40 transition focus:ring-4"
              aria-label="Search dishes and restaurants"
            />
          </div>
          {weather?.suggestion.search.query && (
            <motion.button
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => {
                setQuery(weather.suggestion.search.query ?? "");
                setLoading(true);
              }}
              className="mt-3 inline-flex max-w-full items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-left text-xs font-semibold text-white/90 backdrop-blur transition hover:bg-white/20"
            >
              <span className="shrink-0">{weather.emoji}</span>
              <span className="truncate">
                {weather.headline} · try <span className="text-brand-2">{weather.suggestion.search.query}</span>
              </span>
              <span className="shrink-0">→</span>
            </motion.button>
          )}
          <p className="mt-3 text-xs text-white/50">
            Showing only food that fits your <b className="capitalize text-white/80">{profile.diet}</b> diet
            {profile.allergens.length ? (
              <>
                {" "}
                and skips <b className="text-white/80">{profile.allergens.join(", ").replace("_", " ")}</b>
              </>
            ) : null}
            .
          </p>
        </div>
      </section>

      {/* cuisines */}
      <section className="mt-8">
        <h2 className="font-display text-xl font-bold">Cuisines</h2>
        <div className="no-scrollbar -mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-2">
          {CUISINES.map((c) => {
            const on = cuisine === c;
            return (
              <motion.button
                key={c}
                whileHover={{ y: -4 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  setLoading(true);
                  setCuisine(on ? null : c);
                }}
                className="group flex w-24 shrink-0 flex-col items-center gap-2"
                aria-pressed={on}
              >
                <span className={`relative grid h-20 w-20 place-items-center overflow-hidden rounded-full ring-4 transition ${on ? "ring-brand" : "ring-transparent group-hover:ring-brand/30"}`}>
                  <FoodImg name={{ "South Indian": "Masala Dosa", Chinese: "Veg Hakka Noodles", Biryani: "Veg Dum Biryani", "Street Food": "Pani Puri", Healthy: "Paneer Tikka Salad", Desserts: "Rasmalai", "North Indian": "Dal Makhani", Seafood: "Fish Fry" }[c]} width={200} className="h-full w-full" />
                  <span className="absolute bottom-1 right-1 text-base drop-shadow">{CUISINE_EMOJI[c]}</span>
                </span>
                <span className={`text-center text-xs font-semibold ${on ? "text-brand" : ""}`}>{c}</span>
              </motion.button>
            );
          })}
        </div>
      </section>

      {/* filters */}
      <section className="sticky top-16 z-30 -mx-4 mt-4 bg-background/85 px-4 py-3 backdrop-blur-xl">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
          {FILTERS.map((f) => (
            <button key={f.k} onClick={() => toggle(f.k)} className={`chip ${filters.has(f.k) ? "chip-on" : ""}`} aria-pressed={filters.has(f.k)}>
              {f.l}
            </button>
          ))}
          <span className="mx-1 h-5 w-px shrink-0 bg-line" />
          {SORTS.map((s) => (
            <button
              key={s.k}
              onClick={() => {
                setLoading(true);
                setSort(s.k);
              }}
              className={`chip ${sort === s.k ? "border-night bg-night text-white" : ""}`}
            >
              {s.l}
            </button>
          ))}
        </div>
      </section>

      {/* top picks */}
      <AnimatePresence>
        {!loading && picks.length > 0 && !debounced && !cuisine && filters.size === 0 && (
          <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-6">
            <h2 className="font-display text-xl font-bold">Top picks for you 🔥</h2>
            <div className="no-scrollbar -mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-3">
              {picks.map(({ d, r }) => (
                <DishTile key={d.id} d={d} restaurant={r.name} restaurantId={r.id} />
              ))}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* restaurants */}
      <section className="mt-6">
        <div className="flex items-end justify-between">
          <h2 className="font-display text-xl font-bold">{loading ? "Finding restaurants…" : `${open.length} restaurants open near you`}</h2>
          {!loading && (data?.hidden_unsafe_dishes ?? 0) > 0 && (
            <span className="hidden text-xs text-muted sm:block">🛡 {data!.hidden_unsafe_dishes} dishes hidden for your safety</span>
          )}
        </div>
        {loading ? (
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="overflow-hidden rounded-[28px] border border-line bg-surface">
                <div className="skeleton aspect-[16/10]" />
                <div className="space-y-2 p-4">
                  <div className="skeleton h-5 w-2/3 rounded" />
                  <div className="skeleton h-3 w-1/2 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : open.length === 0 && closed.length === 0 ? (
          <div className="mt-10 rounded-[28px] border border-dashed border-line p-12 text-center">
            <div className="text-5xl">🍽️</div>
            <div className="mt-3 font-display text-xl font-bold">Nothing matches that</div>
            <p className="mt-1 text-sm text-muted">Try fewer filters, or ask Genie to suggest something close.</p>
          </div>
        ) : (
          <motion.div key={params} variants={stagger} initial="hidden" animate="show" className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[...open, ...closed].map((r, i) => (
              <RestaurantCard key={r.id} r={r} index={i} />
            ))}
          </motion.div>
        )}
      </section>
    </div>
  );
}
