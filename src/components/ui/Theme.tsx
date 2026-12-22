"use client";

import { AnimatePresence, motion } from "motion/react";
import { useSyncExternalStore } from "react";

import { THEME_KEY as KEY } from "@/lib/theme-script";

export type ThemePref = "light" | "dark" | "system";

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

function systemDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyTheme(pref: ThemePref) {
  const dark = pref === "dark" || (pref === "system" && systemDark());
  const root = document.documentElement;
  if (root.classList.contains("dark") === dark) return;
  // Animate colours only during the switch, not on every hover/transition.
  root.classList.add("theme-switching");
  root.classList.toggle("dark", dark);
  window.setTimeout(() => root.classList.remove("theme-switching"), 400);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#110b07" : "#fff8f0");
}

export function setThemePref(pref: ThemePref) {
  try {
    if (pref === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, pref);
  } catch {}
  applyTheme(pref);
  emit();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => {
    if (readPref() === "system") applyTheme("system");
    cb();
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      applyTheme(readPref());
      cb();
    }
  };
  mq.addEventListener("change", onSystem);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", onSystem);
    window.removeEventListener("storage", onStorage);
  };
}

/** Whether the page is currently dark (for the toggle icon). */
export function useIsDark() {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
}

export function useThemePref() {
  return useSyncExternalStore(subscribe, readPref, () => "system" as ThemePref);
}

/** Round sun/moon button that flips between light and dark. */
export function ThemeToggle({ className = "", onDark = false }: { className?: string; onDark?: boolean }) {
  const dark = useIsDark();
  return (
    <button
      type="button"
      onClick={() => setThemePref(dark ? "light" : "dark")}
      className={`relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border transition active:scale-90 ${
        onDark ? "border-white/15 bg-white/5 text-white hover:bg-white/10" : "border-line bg-surface text-foreground hover:border-brand/40"
      } ${className}`}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      data-cursor={dark ? "Light" : "Dark"}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={dark ? "moon" : "sun"}
          initial={{ y: 18, rotate: -90, opacity: 0 }}
          animate={{ y: 0, rotate: 0, opacity: 1 }}
          exit={{ y: -18, rotate: 90, opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="text-lg leading-none"
        >
          {dark ? "🌙" : "☀️"}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

/** Three-way picker (Light / Dark / System) for the profile page and account menu. */
export function ThemePicker() {
  const pref = useThemePref();
  const opts: { v: ThemePref; label: string; icon: string }[] = [
    { v: "light", label: "Light", icon: "☀️" },
    { v: "dark", label: "Dark", icon: "🌙" },
    { v: "system", label: "Auto", icon: "💻" },
  ];
  return (
    <div className="grid grid-cols-3 gap-1 rounded-2xl bg-surface-2 p-1" role="radiogroup" aria-label="Theme">
      {opts.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={pref === o.v}
          onClick={() => setThemePref(o.v)}
          className={`relative rounded-xl px-2 py-1.5 text-xs font-semibold transition ${pref === o.v ? "text-foreground" : "text-muted hover:text-foreground"}`}
        >
          {pref === o.v && <motion.span layoutId="theme-pill" className="absolute inset-0 rounded-xl bg-surface shadow-sm ring-1 ring-line" />}
          <span className="relative">
            {o.icon} {o.label}
          </span>
        </button>
      ))}
    </div>
  );
}
