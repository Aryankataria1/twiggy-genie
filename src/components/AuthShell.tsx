"use client";

import Link from "next/link";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { FoodImg, Logo } from "./ui/Food";
import { ThemeToggle } from "./ui/Theme";

const COLLAGE = ["Masala Dosa", "Butter Chicken", "Pani Puri", "Rasmalai", "Veg Thali (Coastal)", "Chole Bhature", "Pav Bhaji", "Kung Pao Chicken", "Gulab Jamun"];

export default function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      {/* Photo collage (desktop) */}
      <div className="grain relative hidden overflow-hidden bg-night lg:block">
        <div className="absolute inset-0 grid -rotate-6 scale-125 grid-cols-3 gap-4 p-4 opacity-90">
          {COLLAGE.map((d, i) => (
            <motion.div
              key={d}
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: [0, i % 2 ? -18 : 18, 0] }}
              transition={{ opacity: { delay: i * 0.06 }, y: { repeat: Infinity, duration: 9 + (i % 3), ease: "easeInOut" } }}
            >
              <FoodImg name={d} width={500} priority className="aspect-[3/4] rounded-[28px]" />
            </motion.div>
          ))}
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-night via-night/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <motion.h2 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="font-display text-5xl font-extrabold leading-tight">
            Your cravings,
            <br />
            <span className="text-gradient">safely sorted.</span>
          </motion.h2>
          <p className="mt-3 max-w-md text-white/70">Genie remembers your diet and allergies, so every suggestion is one you can actually eat.</p>
        </div>
      </div>

      {/* Form */}
      <div className="relative flex items-center justify-center p-5 sm:p-10">
        <div className="pointer-events-none absolute right-0 top-0 h-72 w-72 rounded-full bg-brand-2/20 blur-3xl" />
        <div className="absolute right-5 top-5 z-10">
          <ThemeToggle />
        </div>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="relative w-full max-w-md">
          <Link href="/" className="mb-10 inline-block">
            <Logo />
          </Link>
          <h1 className="font-display text-4xl font-extrabold">{title}</h1>
          {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </motion.div>
      </div>
    </div>
  );
}
