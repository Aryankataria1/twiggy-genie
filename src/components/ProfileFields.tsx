"use client";

import { motion } from "motion/react";

export const CITY_OPTIONS = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
export const DIET_OPTIONS = [
  { v: "veg", l: "Vegetarian", e: "🥦", d: "No meat, fish or egg" },
  { v: "eggetarian", l: "Eggetarian", e: "🥚", d: "Veg + eggs" },
  { v: "jain", l: "Jain", e: "🙏", d: "Veg, no root vegetables" },
  { v: "nonveg", l: "Non-veg", e: "🍗", d: "Everything" },
];
export const ALLERGEN_OPTIONS = [
  { v: "peanut", l: "Peanut", e: "🥜" },
  { v: "tree_nut", l: "Tree nuts", e: "🌰" },
  { v: "dairy", l: "Dairy", e: "🥛" },
  { v: "gluten", l: "Gluten", e: "🌾" },
  { v: "soy", l: "Soy", e: "🫘" },
  { v: "egg", l: "Egg", e: "🥚" },
  { v: "shellfish", l: "Shellfish", e: "🦐" },
];

export interface ProfileState {
  name: string;
  city: string;
  address: string;
  diet: string;
  allergens: string[];
  budget: string;
}

export function toPayload(s: ProfileState) {
  return {
    name: s.name,
    city: s.city,
    address: s.address || undefined,
    diet: s.diet,
    allergens: s.allergens,
    budget: s.budget ? Number(s.budget) : null,
  };
}

export default function ProfileFields({ value, onChange }: { value: ProfileState; onChange: (v: ProfileState) => void }) {
  const set = <K extends keyof ProfileState>(k: K, v: ProfileState[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1.5 block font-semibold">Your name</span>
          <input className="field" value={value.name} onChange={(e) => set("name", e.target.value)} placeholder="Aarav" autoComplete="name" />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-semibold">Usual budget (₹)</span>
          <input className="field" inputMode="numeric" value={value.budget} onChange={(e) => set("budget", e.target.value.replace(/\D/g, ""))} placeholder="e.g. 500" />
        </label>
      </div>

      <div className="text-sm">
        <span className="mb-1.5 block font-semibold">City</span>
        <div className="flex flex-wrap gap-2">
          {CITY_OPTIONS.map((c) => (
            <button type="button" key={c} onClick={() => set("city", c)} className={`chip ${value.city === c ? "chip-on" : ""}`}>
              📍 {c}
            </button>
          ))}
        </div>
      </div>

      <label className="block text-sm">
        <span className="mb-1.5 block font-semibold">Delivery address</span>
        <input className="field" value={value.address} onChange={(e) => set("address", e.target.value)} placeholder="Flat, street, area" autoComplete="street-address" />
      </label>

      <div className="text-sm">
        <span className="mb-1.5 block font-semibold">What do you eat?</span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {DIET_OPTIONS.map((d) => {
            const on = value.diet === d.v;
            return (
              <motion.button
                type="button"
                key={d.v}
                whileTap={{ scale: 0.95 }}
                onClick={() => set("diet", d.v)}
                className={`relative rounded-2xl border-2 p-3 text-left transition ${on ? "border-brand bg-brand/5" : "border-line bg-surface hover:border-brand/30"}`}
              >
                <div className="text-2xl">{d.e}</div>
                <div className="mt-1 font-semibold">{d.l}</div>
                <div className="text-[11px] leading-tight text-muted">{d.d}</div>
                {on && <motion.span layoutId="diet-check" className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-brand text-[10px] text-white">✓</motion.span>}
              </motion.button>
            );
          })}
        </div>
      </div>

      <div className="text-sm">
        <span className="mb-1.5 block font-semibold">
          Allergies <span className="font-normal text-muted">· Genie will never add these</span>
        </span>
        <div className="flex flex-wrap gap-2">
          {ALLERGEN_OPTIONS.map((a) => {
            const on = value.allergens.includes(a.v);
            return (
              <motion.button
                type="button"
                key={a.v}
                whileTap={{ scale: 0.92 }}
                onClick={() => set("allergens", on ? value.allergens.filter((x) => x !== a.v) : [...value.allergens, a.v])}
                className={`chip text-sm ${on ? "border-nonveg bg-red-50 text-nonveg line-through decoration-2" : ""}`}
              >
                {a.e} {a.l}
              </motion.button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
