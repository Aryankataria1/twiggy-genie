"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import type { WeatherHint } from "@/lib/weather";
import { FoodImg } from "./ui/Food";

/** Loads the weather hint for the signed-in user's city (null while loading or if unavailable). */
export function useWeather() {
  const [hint, setHint] = useState<WeatherHint | null>(null);
  useEffect(() => {
    let stop = false;
    fetch("/api/weather", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { hint: null }))
      .then((d) => !stop && setHint(d.hint))
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, []);
  return hint;
}

/** A tappable card: "🌧️ Raining in Pune · 23° → Hot, crispy vada for the rain". */
export default function WeatherTip({ hint, onPick }: { hint: WeatherHint | null; onPick: (text: string) => void }) {
  if (!hint) return null;
  return (
    <motion.button
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => onPick(hint.suggestion.text)}
      data-cursor="Ask"
      className="spotlight group flex w-full items-center gap-3 overflow-hidden rounded-3xl border border-brand/30 bg-gradient-to-r from-brand/10 via-surface to-brand-2/10 p-2.5 text-left shadow-sm transition hover:border-brand/60 hover:shadow-lg"
    >
      <FoodImg name={hint.suggestion.dish} width={250} className="h-16 w-16 shrink-0 rounded-2xl transition duration-500 group-hover:scale-110" />
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-bold text-brand">
          {hint.emoji} {hint.headline}
        </div>
        <div className="text-sm font-semibold leading-snug">{hint.suggestion.text}</div>
      </div>
      <span className="mr-2 text-brand transition group-hover:translate-x-1">→</span>
    </motion.button>
  );
}
