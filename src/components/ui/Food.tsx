"use client";

import { useState } from "react";
import { CUISINE_EMOJI, dishImage, sized, type FoodImage } from "@/lib/food-images";

/** A food photo with a shimmer while loading and a warm gradient + emoji if it can't load. */
export function FoodImg({
  image,
  name,
  cuisine,
  width = 480,
  className = "",
  priority = false,
}: {
  image?: FoodImage | null;
  name?: string;
  cuisine?: string;
  width?: number;
  className?: string;
  priority?: boolean;
}) {
  const img = image ?? dishImage(name);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className={`relative overflow-hidden bg-surface-2 ${className}`}>
      {img && !failed ? (
        <>
          {!loaded && <div className="skeleton absolute inset-0" />}
          {/* eslint-disable-next-line @next/next/no-img-element -- Wikimedia thumbnails are already sized; no optimizer needed */}
          <img
            src={sized(img.src, width)}
            alt={name ?? img.article}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            // An image that finished loading before hydration never fires onLoad: check on mount.
            ref={(el) => {
              if (el?.complete && el.naturalWidth > 0 && !loaded) setLoaded(true);
            }}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={`h-full w-full object-cover transition duration-700 ${loaded ? "scale-100 opacity-100" : "scale-105 opacity-0"}`}
          />
        </>
      ) : (
        <div className="grid h-full w-full place-items-center bg-gradient-to-br from-brand-2/40 via-surface-2 to-brand/30 text-4xl">
          {CUISINE_EMOJI[cuisine ?? ""] ?? "🍽️"}
        </div>
      )}
    </div>
  );
}

/** The Indian food-label square: green dot veg, red triangle non-veg, amber dot egg. */
export function VegMark({ type, size = 14 }: { type: string; size?: number }) {
  const color = type === "veg" ? "var(--veg)" : type === "egg" ? "var(--egg)" : "var(--nonveg)";
  const label = type === "veg" ? "Vegetarian" : type === "egg" ? "Contains egg" : "Non-vegetarian";
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="inline-grid shrink-0 place-items-center rounded-[3px] border-[1.5px] bg-white dark:bg-surface"
      style={{ width: size, height: size, borderColor: color }}
    >
      {type === "nonveg" ? (
        <span style={{ width: 0, height: 0, borderLeft: `${size * 0.26}px solid transparent`, borderRight: `${size * 0.26}px solid transparent`, borderBottom: `${size * 0.44}px solid ${color}` }} />
      ) : (
        <span className="rounded-full" style={{ width: size * 0.46, height: size * 0.46, background: color }} />
      )}
    </span>
  );
}

export function Rating({ value, className = "" }: { value: number; className?: string }) {
  const tone = value >= 4.3 ? "bg-veg" : value >= 3.8 ? "bg-emerald-500" : "bg-egg";
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-white ${tone} ${className}`}>
      {value.toFixed(1)} <span aria-hidden>★</span>
    </span>
  );
}

export function Spice({ level }: { level: number }) {
  return (
    <span className="inline-flex items-center" title={`Spice ${level}/5`} aria-label={`Spice level ${level} of 5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className={`text-[11px] ${i < level ? "" : "opacity-20 grayscale"}`}>
          🌶
        </span>
      ))}
    </span>
  );
}

export function Logo({ className = "", light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="relative grid h-9 w-9 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand-2 text-lg shadow-[0_6px_20px_-6px_rgb(255_90_31/0.8)]">
        <span className="font-display font-extrabold text-white">t</span>
        <span className="absolute -right-1 -top-1 text-xs">✨</span>
      </span>
      <span className={`font-display text-lg font-bold ${light ? "text-white" : ""}`}>
        twiggy<span className="text-brand">genie</span>
      </span>
    </span>
  );
}

export const ALLERGEN_LABEL: Record<string, string> = {
  dairy: "Dairy",
  gluten: "Gluten",
  soy: "Soy",
  peanut: "Peanut",
  tree_nut: "Tree nuts",
  egg: "Egg",
  shellfish: "Shellfish",
};
