/**
 * Starter prompts for Genie's empty state. The dataset's cuisines differ a lot by city (no biryani in Bengaluru,
 * Delhi or Pune; no Desserts in Mumbai, Hyderabad or Chennai), so every prompt must be one that works in all six.
 * `search` is the equivalent catalogue search: tests/suggestions.test.ts runs it for each city.
 */
export const SUGGESTIONS = [
  { text: "Something spicy under ₹300 that arrives in 30 minutes", dish: "Chilli Paneer", tag: "🌶 Spicy & quick", search: { min_spice: 3, max_price: 300, max_eta_minutes: 30 } },
  { text: "A comforting rice dish under ₹300", dish: "Lemon Rice", tag: "🍚 Comfort", search: { query: "rice", max_price: 300 } },
  { text: "Paneer for two under ₹600", dish: "Paneer Butter Masala", tag: "🧀 Sharing", search: { query: "paneer", max_price: 300 } },
  { text: "Kuch vada bhejo under 300", dish: "Medu Vada", tag: "🍽 Hinglish", search: { query: "vada", max_price: 300 } },
];

export const EXAMPLE = { text: "a paneer dish under ₹300", search: { query: "paneer", max_price: 300 } };
