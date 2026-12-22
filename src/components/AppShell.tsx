"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useState, type ReactNode } from "react";
import CartDrawer from "./cart/CartDrawer";
import { CartProvider, useCart } from "./cart/CartContext";
import Checkout from "./cart/Checkout";
import { ThemePicker, ThemeToggle } from "./ui/Theme";
import { Logo } from "./ui/Food";
import type { Profile } from "./types";

const NAV = [
  { href: "/", label: "Genie", icon: "✨" },
  { href: "/explore", label: "Explore", icon: "🍽️" },
  { href: "/orders", label: "Orders", icon: "🛵" },
  { href: "/profile", label: "Profile", icon: "🙂" },
];

export default function AppShell({ profile, children, bare = false }: { profile: Profile; children: ReactNode; bare?: boolean }) {
  return (
    <CartProvider>
      <Shell profile={profile} bare={bare}>
        {children}
      </Shell>
      <CartDrawer />
      <Checkout />
    </CartProvider>
  );
}

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

function Shell({ profile, children, bare }: { profile: Profile; children: ReactNode; bare: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const { cart, setOpen } = useCart();
  const [menu, setMenu] = useState(false);
  const count = cart?.item_count ?? 0;

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <div className={`flex min-h-dvh flex-col ${bare ? "h-dvh" : ""}`}>
      <header className="sticky top-0 z-40 border-b border-line/70 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:px-6">
          <Link href="/" aria-label="Twiggy Genie home">
            <Logo />
          </Link>
          <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.slice(0, 3).map((n) => {
              const on = isActive(path, n.href);
              return (
                <Link key={n.href} href={n.href} className={`relative rounded-full px-4 py-2 text-sm font-semibold transition ${on ? "text-white" : "text-muted hover:text-foreground"}`}>
                  {on && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-night dark:ring-1 dark:ring-line" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
                  <span className="relative">
                    {n.icon} {n.label}
                  </span>
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <Link href="/profile" className="hidden items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium transition hover:border-brand/40 lg:flex" title="Your food profile">
              <span className={`h-2 w-2 rounded-full ${profile.diet === "nonveg" ? "bg-nonveg" : profile.diet === "eggetarian" ? "bg-egg" : "bg-veg"}`} />
              <span className="capitalize">{profile.diet === "nonveg" ? "Non-veg" : profile.diet}</span>
              {profile.allergens.length > 0 && <span className="text-muted">· no {profile.allergens.join(", ").replace("_", " ")}</span>}
              <span className="text-muted">· 📍 {profile.city}</span>
            </Link>
            <ThemeToggle />
            <motion.button
              data-cursor={count ? "Cart" : undefined}
              onClick={() => setOpen(true)}
              whileTap={{ scale: 0.92 }}
              className="relative flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgb(255_90_31/0.9)]"
              aria-label={`Cart, ${count} items`}
            >
              <span>🛍️</span>
              <span className="hidden sm:inline">{cart?.total ? `₹${cart.total}` : "Cart"}</span>
              <AnimatePresence>
                {count > 0 && (
                  <motion.span
                    key={count}
                    initial={{ scale: 0 }}
                    animate={{ scale: [1.6, 1] }}
                    exit={{ scale: 0 }}
                    className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-night px-1 text-[10px] font-bold"
                  >
                    {count}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
            <div className="relative hidden md:block">
              <button onClick={() => setMenu((m) => !m)} className="grid h-10 w-10 place-items-center rounded-full border border-line bg-surface font-display font-bold uppercase transition hover:border-brand/40" aria-label="Account menu">
                {(profile.name || profile.email || "?").slice(0, 1)}
              </button>
              <AnimatePresence>
                {menu && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    onMouseLeave={() => setMenu(false)}
                    className="absolute right-0 top-12 w-56 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-xl"
                  >
                    <div className="px-3 py-2 text-xs text-muted">{profile.email}</div>
                    <div className="px-1.5 pb-1.5">
                      <ThemePicker />
                    </div>
                    <MenuLink href="/profile" onClick={() => setMenu(false)}>
                      🙂 Food profile
                    </MenuLink>
                    <MenuLink href="/orders" onClick={() => setMenu(false)}>
                      🛵 My orders
                    </MenuLink>
                    <MenuLink href="/connect" onClick={() => setMenu(false)}>
                      🔌 Connect Claude / ChatGPT
                    </MenuLink>
                    <button onClick={logout} className="w-full rounded-xl px-3 py-2 text-left text-sm text-nonveg transition hover:bg-err">
                      ↩ Log out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>

      <div className={`flex-1 pb-20 md:pb-0 ${bare ? "min-h-0" : ""}`}>{children}</div>

      {/* Mobile tab bar */}
      <nav className="fixed inset-x-3 bottom-3 z-40 flex items-center justify-around rounded-full border border-line bg-surface/90 px-2 py-1.5 shadow-[0_12px_40px_-12px_rgb(0_0_0/0.25)] backdrop-blur-xl md:hidden" aria-label="Main">
        {NAV.map((n) => {
          const on = isActive(path, n.href);
          return (
            <Link key={n.href} href={n.href} className="relative flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 text-[10px] font-semibold">
              {on && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-surface-2" />}
              <span className="relative text-lg leading-none">{n.icon}</span>
              <span className={`relative ${on ? "text-brand" : "text-muted"}`}>{n.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function MenuLink({ href, children, onClick }: { href: string; children: ReactNode; onClick: () => void }) {
  return (
    <Link href={href} onClick={onClick} className="block rounded-xl px-3 py-2 text-sm transition hover:bg-surface-2">
      {children}
    </Link>
  );
}
