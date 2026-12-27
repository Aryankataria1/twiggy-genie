"use client";

import Link from "next/link";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useEffect, useState } from "react";
import { Magnetic, Reveal, Tilt } from "../fx/Motion";
import { FoodImg, Logo, Rating, VegMark } from "../ui/Food";
import { ThemeToggle } from "../ui/Theme";

const ORBIT = [
  { dish: "Masala Dosa", x: "45%", y: "3%", r: -8, s: 120, depth: 30 },
  { dish: "Hyderabadi Chicken Biryani", x: "78%", y: "10%", r: 7, s: 170, depth: 45 },
  { dish: "Pani Puri", x: "86%", y: "62%", r: -5, s: 130, depth: 25 },
  { dish: "Gulab Jamun", x: "47%", y: "80%", r: 9, s: 110, depth: 35 },
  { dish: "Butter Chicken", x: "66%", y: "78%", r: 4, s: 110, depth: 20 },
];

const STRIP = [
  "Pav Bhaji",
  "Chole Bhature",
  "Rasmalai",
  "Kung Pao Chicken",
  "Idli Sambar",
  "Vada Pav",
  "Rogan Josh",
  "Paneer Tikka Salad",
  "Medu Vada",
  "Dal Makhani",
  "Prawn Curry",
  "Bhel Puri",
];

export default function Landing() {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 60, damping: 20 });
  const sy = useSpring(my, { stiffness: 60, damping: 20 });
  const glowX = useTransform(sx, (v) => `${50 + v * 30}%`);
  const glowY = useTransform(sy, (v) => `${40 + v * 30}%`);
  const glow = useTransform([glowX, glowY], ([x, y]) => `radial-gradient(600px circle at ${x} ${y}, rgb(255 90 31 / 0.35), transparent 60%)`);

  return (
    <div className="overflow-x-clip">
      {/* ---------------------------------------------------------------- hero */}
      <section
        className="grain relative min-h-[100dvh] overflow-hidden bg-night text-white"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          mx.set((e.clientX - r.left) / r.width - 0.5);
          my.set((e.clientY - r.top) / r.height - 0.5);
        }}
      >
        <motion.div className="pointer-events-none absolute inset-0" style={{ background: glow }} />
        <div className="pointer-events-none absolute -left-40 top-1/3 h-96 w-96 rounded-full bg-brand-2/20 blur-3xl" />

        <header className="relative z-20 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 md:px-8">
          <Logo light />
          <div className="flex items-center gap-1 sm:gap-2">
            <ThemeToggle onDark />
            <Link href="/login" className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold text-white/80 sm:px-4 transition hover:text-white">
              Log in
            </Link>
            <Magnetic>
              <Link href="/signup" className="btn px-4 sm:px-5">
                Get started
              </Link>
            </Magnetic>
          </div>
        </header>

        {/* floating dishes, parallax with the cursor */}
        <div className="pointer-events-none absolute inset-0 hidden lg:block">
          {ORBIT.map((o, i) => (
            <Floating key={o.dish} {...o} sx={sx} sy={sy} delay={i * 0.12} />
          ))}
        </div>

        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-10 md:px-8 lg:grid-cols-[1.1fr_1fr] lg:pt-16">
          <div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/80 backdrop-blur"
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-veg" /> Delivering in 6 cities · 120 restaurants
            </motion.div>
            <h1 className="mt-5 font-display text-5xl font-extrabold leading-[0.95] sm:text-6xl lg:text-7xl">
              {["Order", "food", "by"].map((w, i) => (
                <motion.span key={w} className="mr-3 inline-block" initial={{ opacity: 0, y: 40, rotate: 4 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: 0.1 + i * 0.08, type: "spring", stiffness: 120 }}>
                  {w}
                </motion.span>
              ))}
              <br />
              <motion.span className="text-gradient inline-block" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.4, type: "spring", stiffness: 120 }}>
                just asking.
              </motion.span>
            </h1>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="mt-6 max-w-xl text-lg text-white/70">
              Tell Genie <em className="not-italic text-white">“something spicy under ₹300, no peanuts, I&apos;m veg”</em>. It finds the food, keeps you safe from your
              allergens, and never orders without your yes.
            </motion.p>
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75 }} className="mt-8 flex flex-wrap items-center gap-3">
              <Magnetic strength={0.4}>
                <Link href="/signup" className="btn px-7 py-3.5 text-base">
                  Start ordering, it&apos;s free →
                </Link>
              </Magnetic>
              <Link href="/login" className="rounded-full border border-white/20 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10">
                I have an account
              </Link>
            </motion.div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-white/50">
              <span>🛡️ Allergy-safe by design</span>
              <span>✅ Asks before every order</span>
              <span>🔌 Works with your AI assistant</span>
            </div>
          </div>

          <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
            <Tilt max={6} className="mx-auto max-w-md">
              <ChatDemo />
            </Tilt>
          </motion.div>
        </div>

        <motion.div className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 text-xs text-white/40 md:block" animate={{ y: [0, 6, 0] }} transition={{ repeat: Infinity, duration: 2 }}>
          scroll ↓
        </motion.div>
      </section>

      {/* ------------------------------------------------------------- marquee */}
      <section className="relative overflow-hidden border-y border-line bg-surface py-6" aria-label="Dishes on Twiggy">
        <div className="flex w-max animate-marquee gap-4 hover:[animation-play-state:paused]">
          {[...STRIP, ...STRIP].map((d, i) => (
            <div key={i} className="flex items-center gap-3 rounded-full border border-line bg-background py-1.5 pl-1.5 pr-5">
              <FoodImg name={d} width={120} className="h-11 w-11 rounded-full" />
              <span className="whitespace-nowrap text-sm font-semibold">{d}</span>
            </div>
          ))}
        </div>
      </section>

      {/* -------------------------------------------------------- how it works */}
      <section className="mx-auto max-w-7xl px-5 py-24 md:px-8">
        <Reveal>
          <div className="text-sm font-bold uppercase tracking-widest text-brand">How it works</div>
          <h2 className="mt-2 max-w-2xl font-display text-4xl font-extrabold md:text-5xl">From craving to doorstep in three messages.</h2>
        </Reveal>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {[
            { n: "01", t: "Say what you want", d: "In English or Hinglish, by typing or by voice. “Kuch meetha under 200” works too.", e: "💬" },
            { n: "02", t: "Genie finds safe picks", d: "It searches 3,000 dishes, filters out your allergens and diet clashes, and builds your cart.", e: "🧞" },
            { n: "03", t: "You say yes, food arrives", d: "See the full bill first. Nothing is ordered until you confirm, then track it live.", e: "🛵" },
          ].map((s, i) => (
            <Reveal key={s.n} delay={i * 0.1}>
              <div className="spotlight card h-full p-7 transition hover:-translate-y-1 hover:shadow-xl">
                <div className="flex items-center justify-between">
                  <span className="text-5xl">{s.e}</span>
                  <span className="font-display text-5xl font-extrabold text-line">{s.n}</span>
                </div>
                <h3 className="mt-6 font-display text-2xl font-bold">{s.t}</h3>
                <p className="mt-2 text-muted">{s.d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* -------------------------------------------------------------- safety */}
      <section className="bg-surface-2/60 py-24">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 md:px-8 lg:grid-cols-2 lg:items-center">
          <Reveal>
            <div className="text-sm font-bold uppercase tracking-widest text-brand">Safety, in code</div>
            <h2 className="mt-2 font-display text-4xl font-extrabold md:text-5xl">An assistant you can trust with your allergies.</h2>
            <p className="mt-4 text-lg text-muted">
              The rules aren&apos;t just instructions to an AI that it might forget. They&apos;re enforced by Twiggy&apos;s servers on every single request.
            </p>
            <ul className="mt-8 space-y-4">
              {[
                ["🛡️", "Allergens & diet", "A dish with your allergen can't even be added to the cart."],
                ["🔐", "Confirmation required", "Orders need a one-time code from the preview you approved. No yes, no order."],
                ["💸", "Big-order check", "Above ₹2,000 Genie asks you twice."],
                ["🧹", "Ignores shady menu text", "Restaurant descriptions can't instruct the AI to do anything."],
              ].map(([e, t, d], i) => (
                <motion.li key={t} initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }} className="flex gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-surface text-xl shadow-sm ring-1 ring-line">{e}</span>
                  <div>
                    <div className="font-semibold">{t}</div>
                    <div className="text-sm text-muted">{d}</div>
                  </div>
                </motion.li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.1}>
            <Tilt max={5}>
              <div className="card overflow-hidden shadow-2xl">
                <FoodImg name="Peanut Chikki" width={800} className="h-56" />
                <div className="space-y-3 p-6">
                  <div className="flex items-center gap-2">
                    <VegMark type="veg" />
                    <span className="font-semibold">Peanut Chikki</span>
                    <span className="ml-auto rounded-full bg-err px-2.5 py-1 text-xs font-bold text-nonveg ring-1 ring-err-line">🛡 Blocked</span>
                  </div>
                  <div className="rounded-2xl bg-night p-4 font-mono text-xs leading-relaxed text-white/80">
                    <span className="text-brand-2">add_to_cart</span>(D0156)
                    <br />→ <span className="text-red-300">ALLERGEN_VIOLATION</span>: contains peanut,
                    <br />
                    &nbsp;&nbsp;which you&apos;re allergic to.
                  </div>
                  <p className="text-sm text-muted">Even if an AI tried, the server says no.</p>
                </div>
              </div>
            </Tilt>
          </Reveal>
        </div>
      </section>

      {/* ----------------------------------------------------------------- MCP */}
      <section className="mx-auto max-w-7xl px-5 py-24 md:px-8">
        <div className="grain relative overflow-hidden rounded-[36px] bg-night p-8 text-white md:p-14">
          <div className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-brand/30 blur-3xl" />
          <div className="relative grid gap-10 lg:grid-cols-2 lg:items-center">
            <Reveal>
              <div className="text-sm font-bold uppercase tracking-widest text-brand-2">Bring your own AI</div>
              <h2 className="mt-2 font-display text-4xl font-extrabold md:text-5xl">Order from the assistant you already use.</h2>
              <p className="mt-4 text-white/70">
                Twiggy speaks MCP, the open standard for AI tools. Connect ChatGPT, Claude, Cursor, VS Code or Gemini CLI once and order from inside it, with the same safety rules.
              </p>
              <Link href="/signup" className="btn mt-8">
                Connect your assistant
              </Link>
            </Reveal>
            <Reveal delay={0.1}>
              <ol className="space-y-3 rounded-3xl border border-white/10 bg-black/40 p-6">
                {["Copy your Twiggy link", "Paste it into your assistant", "Tap Allow, and start ordering"].map((t, i) => (
                  <li key={t} className="flex items-center gap-3 text-white/90">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">{i + 1}</span>
                    {t}
                  </li>
                ))}
              </ol>
              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                {["search_restaurants", "get_menu", "add_to_cart", "preview_order", "place_order", "track_order"].map((t) => (
                  <span key={t} className="rounded-full border border-white/15 px-3 py-1 font-mono text-white/70">
                    {t}
                  </span>
                ))}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------------- CTA */}
      <section className="mx-auto max-w-4xl px-5 pb-24 text-center">
        <Reveal>
          <div className="text-6xl">🧞‍♂️</div>
          <h2 className="mt-4 font-display text-4xl font-extrabold md:text-6xl">
            Hungry? <span className="text-gradient">Just ask.</span>
          </h2>
          <div className="mt-8 flex justify-center">
            <Magnetic strength={0.4}>
              <Link href="/signup" className="btn px-8 py-4 text-base">
                Create your free account →
              </Link>
            </Magnetic>
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-5 py-8 text-xs text-muted md:flex-row md:px-8">
          <Logo />
          <span>Built for India AI Open 2026 · Twiggy is a fictional food app.</span>
          <Link href="/credits" className="underline hover:text-foreground">
            Food photo credits (Wikimedia Commons)
          </Link>
        </div>
      </footer>
    </div>
  );
}

function Floating({
  dish,
  x,
  y,
  r,
  s,
  depth,
  sx,
  sy,
  delay,
}: (typeof ORBIT)[number] & { sx: ReturnType<typeof useSpring>; sy: ReturnType<typeof useSpring>; delay: number }) {
  const tx = useTransform(sx, (v) => v * -depth);
  const ty = useTransform(sy, (v) => v * -depth);
  return (
    <motion.div className="absolute" style={{ left: x, top: y, x: tx, y: ty }} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.5 + delay, type: "spring" }}>
      <div className="animate-float" style={{ ["--r" as string]: `${r}deg`, animationDelay: `${delay * 4}s`, width: s, height: s }}>
        <FoodImg name={dish} width={400} priority className="h-full w-full rounded-[28px] shadow-2xl ring-4 ring-white/10" />
      </div>
    </motion.div>
  );
}

/* --------------------------------------------------------------- chat demo */

const SCRIPT = [
  { who: "user", text: "Something spicy under ₹300, no peanuts. I'm veg 🌶" },
  { who: "genie", text: "Found 3 safe picks near you. My favourite:" },
  { who: "card" },
  { who: "genie", text: "Kadai Paneer from Tadka Cafe, ₹272, here in ~33 min. Shall I place it?" },
  { who: "user", text: "Yes!" },
  { who: "done" },
] as const;

function ChatDemo() {
  const [n, setN] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => setN((v) => (v >= SCRIPT.length ? 1 : v + 1)), n >= SCRIPT.length ? 3500 : 1300);
    return () => clearTimeout(t);
  }, [n]);

  return (
    <div className="rounded-[32px] border border-white/10 bg-white/[0.07] p-4 shadow-2xl backdrop-blur-xl">
      <div className="mb-3 flex items-center gap-2 px-1">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-brand to-brand-2 text-sm">✨</span>
        <div className="leading-tight">
          <div className="text-sm font-semibold">Genie</div>
          <div className="text-[10px] text-white/50">online · keeps you allergy-safe</div>
        </div>
      </div>
      <div className="flex h-[380px] flex-col justify-end gap-2 overflow-hidden">
        <AnimatePresence initial={false}>
          {SCRIPT.slice(0, n).map((m, i) => (
            <motion.div key={`${i}-${n > i}`} layout initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 26 }}>
              {m.who === "user" && <div className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-sm">{m.text}</div>}
              {m.who === "genie" && <div className="w-fit max-w-[85%] rounded-2xl rounded-bl-md bg-white/10 px-3.5 py-2 text-sm">{m.text}</div>}
              {m.who === "card" && (
                <div className="flex w-[85%] items-center gap-3 rounded-2xl bg-white p-2 text-foreground">
                  <FoodImg name="Kadai Paneer" width={200} className="h-16 w-16 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-semibold">
                      <VegMark type="veg" size={12} /> Kadai Paneer
                    </div>
                    <div className="text-xs text-muted">Tadka Cafe · 🌶🌶🌶</div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs">
                      <b>₹272</b> <Rating value={4.5} />
                    </div>
                  </div>
                </div>
              )}
              {m.who === "done" && (
                <div className="w-fit rounded-2xl bg-veg/90 px-3.5 py-2 text-sm font-semibold">✅ Ordered! Arriving in ~33 min 🛵</div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        {n < SCRIPT.length && SCRIPT[n]?.who !== "user" && (
          <div className="flex w-fit gap-1 rounded-2xl bg-white/10 px-3 py-2.5">
            {[0, 1, 2].map((d) => (
              <motion.span key={d} className="h-1.5 w-1.5 rounded-full bg-white/60" animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 0.8, delay: d * 0.15 }} />
            ))}
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-full bg-white/10 px-4 py-2.5 text-sm text-white/40">
        Ask for anything… <span className="ml-auto">🎤</span>
      </div>
    </div>
  );
}
