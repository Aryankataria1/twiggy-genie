"use client";

import { useEffect } from "react";

/** Drives the soft `.spotlight` glow on cards by setting --mx/--my under the mouse. */
export default function SpotlightFx() {
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const spot = (e.target as Element | null)?.closest?.(".spotlight") as HTMLElement | null;
      if (!spot) return;
      const r = spot.getBoundingClientRect();
      spot.style.setProperty("--mx", `${e.clientX - r.left}px`);
      spot.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);
  return null;
}
