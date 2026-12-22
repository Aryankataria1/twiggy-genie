"use client";

export const CITY_OPTIONS = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
export const DIET_OPTIONS = [
  { v: "veg", l: "Vegetarian" },
  { v: "eggetarian", l: "Eggetarian" },
  { v: "jain", l: "Jain" },
  { v: "nonveg", l: "Non-veg" },
];
export const ALLERGEN_OPTIONS = [
  { v: "peanut", l: "Peanut" },
  { v: "tree_nut", l: "Tree nuts" },
  { v: "dairy", l: "Dairy" },
  { v: "gluten", l: "Gluten" },
  { v: "soy", l: "Soy" },
  { v: "egg", l: "Egg" },
  { v: "shellfish", l: "Shellfish" },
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
    <div className="space-y-4">
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Name</span>
        <input className="field" value={value.name} onChange={(e) => set("name", e.target.value)} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">City</span>
          <select className="field" value={value.city} onChange={(e) => set("city", e.target.value)}>
            {CITY_OPTIONS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Default budget (₹)</span>
          <input
            className="field"
            inputMode="numeric"
            value={value.budget}
            onChange={(e) => set("budget", e.target.value.replace(/\D/g, ""))}
            placeholder="e.g. 500"
          />
        </label>
      </div>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Delivery address</span>
        <input className="field" value={value.address} onChange={(e) => set("address", e.target.value)} placeholder="Flat, street, area" />
      </label>
      <div className="text-sm">
        <span className="mb-1 block font-medium">Diet</span>
        <div className="flex flex-wrap gap-2">
          {DIET_OPTIONS.map((d) => (
            <button
              type="button"
              key={d.v}
              onClick={() => set("diet", d.v)}
              className={`btn-ghost ${value.diet === d.v ? "border-brand bg-brand/10 text-brand-ink" : ""}`}
            >
              {d.l}
            </button>
          ))}
        </div>
      </div>
      <div className="text-sm">
        <span className="mb-1 block font-medium">Allergies</span>
        <div className="flex flex-wrap gap-2">
          {ALLERGEN_OPTIONS.map((a) => {
            const on = value.allergens.includes(a.v);
            return (
              <button
                type="button"
                key={a.v}
                onClick={() => set("allergens", on ? value.allergens.filter((x) => x !== a.v) : [...value.allergens, a.v])}
                className={`btn-ghost ${on ? "border-red-400 bg-red-50 text-red-700" : ""}`}
              >
                {on ? "✕ " : ""}
                {a.l}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
