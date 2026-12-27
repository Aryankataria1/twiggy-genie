"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { restaurantImage } from "@/lib/food-images";
import { useCart } from "../cart/CartContext";
import { FoodImg, Rating, VegMark, ALLERGEN_LABEL } from "../ui/Food";
import { useToast } from "../ui/Toast";

interface MenuDish {
  id: string;
  name: string;
  price: number;
  veg_type: string;
  spice_level: number;
  allergens: string[];
  rating: number;
  eta_minutes: number;
}
interface GroupItem {
  id: string;
  member_name: string;
  dish_id: string;
  name: string;
  veg_type: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  mine: boolean;
}
export interface GroupData {
  group_id: string;
  status: "open" | "checked_out" | "expired" | "closed";
  expires_at: string;
  is_host: boolean;
  host_name: string;
  host_rules: { diet: string; avoid_allergens: string[] };
  restaurant: { id: string; name: string; cuisine: string; rating: number; distance_km: number; description?: string };
  menu: MenuDish[];
  items: GroupItem[];
  members: { name: string; items: number; total: number }[];
  total: number;
}

const KEY_STORE = "twiggy-member-key";
const NAME_STORE = "twiggy-member-name";
const ALLERGY_STORE = "twiggy-member-allergies";

function memberKey(): string {
  let k = localStorage.getItem(KEY_STORE);
  if (!k) {
    k = crypto.randomUUID();
    localStorage.setItem(KEY_STORE, k);
  }
  return k;
}

const DIET_LABEL: Record<string, string> = { veg: "vegetarian", jain: "Jain", eggetarian: "eggetarian", nonveg: "non-veg" };

export default function GroupRoom({ id, defaultName = "" }: { id: string; defaultName?: string }) {
  const toast = useToast();
  const [data, setData] = useState<GroupData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [allergies, setAllergies] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const keyRef = useRef("");

  const load = useCallback(async () => {
    const r = await fetch(`/api/groups/${encodeURIComponent(id)}?member_key=${encodeURIComponent(keyRef.current)}`, { cache: "no-store" });
    const body = await r.json().catch(() => ({}));
    if (r.ok) setData(body);
    else setError(body.error?.message ?? "This group order couldn't be loaded.");
  }, [id]);

  // First load: restore this browser's member key, name and allergies, then poll so everyone sees new picks.
  useEffect(() => {
    keyRef.current = memberKey();
    let stop = false;
    void load().then(() => {
      if (stop) return;
      setName((n) => n || localStorage.getItem(NAME_STORE) || defaultName);
      try {
        setAllergies(JSON.parse(localStorage.getItem(ALLERGY_STORE) ?? "[]"));
      } catch {}
    });
    const t = window.setInterval(() => void load(), 4000);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [load, defaultName]);

  const open = data?.status === "open";
  const menu = useMemo(
    () => (data?.menu ?? []).filter((d) => !d.allergens.some((a) => allergies.includes(a))).filter((d) => !q || d.name.toLowerCase().includes(q.toLowerCase())),
    [data, allergies, q],
  );

  async function add(d: MenuDish) {
    if (!name.trim()) {
      toast("Add your name first, so everyone knows whose it is", "error");
      document.getElementById("member-name")?.focus();
      return;
    }
    setBusy(d.id);
    localStorage.setItem(NAME_STORE, name.trim());
    const r = await fetch(`/api/groups/${encodeURIComponent(id)}/items`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: name.trim(), member_key: keyRef.current, dish_id: d.id, quantity: 1, allergens: allergies }),
    });
    const body = await r.json().catch(() => ({}));
    setBusy(null);
    if (r.ok) {
      setData(body);
      toast(`${d.name} added for ${name.trim()}`);
    } else toast(body.error?.message ?? "Couldn't add that", "error");
  }

  async function remove(itemId: string) {
    setBusy(itemId);
    const r = await fetch(`/api/groups/${encodeURIComponent(id)}/items/${itemId}?member_key=${encodeURIComponent(keyRef.current)}`, { method: "DELETE" });
    const body = await r.json().catch(() => ({}));
    setBusy(null);
    if (r.ok) setData(body);
    else toast(body.error?.message ?? "Couldn't remove that", "error");
  }

  function toggleAllergy(a: string) {
    setAllergies((cur) => {
      const next = cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a];
      localStorage.setItem(ALLERGY_STORE, JSON.stringify(next));
      return next;
    });
  }

  if (error)
    return (
      <div className="mx-auto max-w-md px-5 py-24 text-center">
        <div className="text-6xl">🔗</div>
        <h1 className="mt-4 font-display text-3xl font-extrabold">Link not working</h1>
        <p className="mt-2 text-muted">{error}</p>
        <Link href="/" className="btn mt-6">
          Go to Twiggy
        </Link>
      </div>
    );
  if (!data)
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 md:px-6">
        <div className="skeleton h-56 rounded-[32px]" />
        <div className="skeleton h-96 rounded-[32px]" />
      </div>
    );

  const cover = restaurantImage(data.restaurant.cuisine, data.menu.map((d) => d.name));
  const byMember = data.members.map((m) => ({ ...m, lines: data.items.filter((i) => i.member_name === m.name) }));

  return (
    <div className="pb-32 lg:pb-10">
      {/* header */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          <FoodImg image={cover} cuisine={data.restaurant.cuisine} width={1280} priority className="h-full w-full" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-night via-night/70 to-night/30" />
        <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-10 text-white md:px-6 md:pt-14">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
            👥 Group order · {data.members.length} {data.members.length === 1 ? "person" : "people"} in
          </motion.div>
          <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="mt-3 font-display text-3xl font-extrabold md:text-5xl">
            {data.is_host ? "Your" : `${data.host_name}'s`} group order from {data.restaurant.name}
          </motion.h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-white/85">
            <Rating value={data.restaurant.rating} />
            <span>{data.restaurant.cuisine}</span>·<span>{data.restaurant.distance_km} km</span>
            {open && <span>· open until {new Date(data.expires_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span>}
          </div>
          <p className="mt-3 max-w-2xl text-sm text-white/75">
            🛡 Only dishes that fit {data.is_host ? "your" : `${data.host_name}'s`} profile are shown ({DIET_LABEL[data.host_rules.diet] ?? data.host_rules.diet}
            {data.host_rules.avoid_allergens.length ? `, no ${data.host_rules.avoid_allergens.map((a) => ALLERGEN_LABEL[a] ?? a).join(", ")}` : ""}). Twiggy checks every pick on the server.
          </p>
          {data.is_host && open && <ShareBox id={data.group_id} restaurant={data.restaurant.name} />}
        </div>
      </section>

      {!open && (
        <div className="mx-auto mt-6 max-w-6xl px-4 md:px-6">
          <div className="rounded-3xl bg-surface-2 p-4 text-sm">
            {data.status === "checked_out" ? "✅ The host has checked out this group order. Nothing more can be added." : "⏰ This group order has closed."}
          </div>
        </div>
      )}

      <div className="mx-auto mt-6 grid max-w-6xl gap-6 px-4 md:px-6 lg:grid-cols-[1fr_360px]">
        {/* menu */}
        <div className="min-w-0">
          {open && (
            <div className="card p-4 md:p-5">
              <label htmlFor="member-name" className="text-sm font-semibold">
                Your name
              </label>
              <input id="member-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="So the group knows whose order it is" className="field mt-1.5" />
              <div className="mt-3 text-sm font-semibold">
                Any allergies? <span className="font-normal text-muted">Dishes with these are hidden and refused for you.</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Object.entries(ALLERGEN_LABEL).map(([a, label]) => (
                  <button key={a} type="button" onClick={() => toggleAllergy(a)} className={`chip ${allergies.includes(a) ? "chip-on" : ""}`} aria-pressed={allergies.includes(a)}>
                    {allergies.includes(a) ? "✕ " : ""}
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="sticky top-16 z-20 -mx-4 mt-4 bg-background/85 px-4 py-3 backdrop-blur-xl md:mx-0 md:px-0">
            <input value={q} onChange={(e) => setQ(e.target.value)} className="field rounded-full" placeholder={`Search ${data.restaurant.name}'s menu`} />
          </div>

          <ul className="mt-2 grid gap-3 xl:grid-cols-2">
            {menu.map((d, i) => (
              <motion.li
                key={d.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 10) * 0.03 }}
                className="flex items-center gap-3 rounded-3xl border border-line bg-surface p-3"
              >
                <FoodImg name={d.name} width={250} className="h-20 w-20 shrink-0 rounded-2xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <VegMark type={d.veg_type} size={12} />
                    <span className="line-clamp-2">{d.name}</span>
                  </div>
                  <div className="mt-0.5 text-sm text-muted">
                    ₹{d.price} · ★ {d.rating} · 🛵 {d.eta_minutes} min
                  </div>
                </div>
                {open && (
                  <button onClick={() => add(d)} disabled={busy === d.id} className="shrink-0 rounded-full border-2 border-brand bg-surface px-4 py-1.5 text-sm font-bold text-brand transition hover:bg-brand hover:text-white disabled:opacity-60" data-cursor="Add">
                    {busy === d.id ? "…" : "ADD +"}
                  </button>
                )}
              </motion.li>
            ))}
          </ul>
          {menu.length === 0 && <p className="py-10 text-center text-sm text-muted">No dishes match. Try another search or fewer allergies.</p>}
        </div>

        {/* everyone's picks */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Everyone&apos;s picks</h2>
              <span className="flex items-center gap-1 rounded-full bg-veg/10 px-2 py-0.5 text-[10px] font-bold text-veg">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-veg" /> LIVE
              </span>
            </div>
            {byMember.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted">
                <div className="text-4xl">🍽️</div>
                <p className="mt-2">Nobody has picked yet. Be the first!</p>
              </div>
            ) : (
              <ul className="mt-3 space-y-4">
                <AnimatePresence initial={false}>
                  {byMember.map((m) => (
                    <motion.li key={m.name} layout initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                      <div className="flex items-center gap-2">
                        <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-brand to-brand-2 text-xs font-bold uppercase text-white">{m.name.slice(0, 1)}</span>
                        <span className="font-semibold">{m.name}</span>
                        <span className="ml-auto text-sm tabular-nums text-muted">₹{m.total}</span>
                      </div>
                      <ul className="mt-1.5 space-y-1 pl-9">
                        {m.lines.map((i) => (
                          <li key={i.id} className="flex items-center gap-2 text-sm">
                            <VegMark type={i.veg_type} size={10} />
                            <span className="min-w-0 flex-1 truncate">
                              {i.name} <span className="text-muted">× {i.quantity}</span>
                            </span>
                            {open && (i.mine || data.is_host) && (
                              <button onClick={() => remove(i.id)} disabled={busy === i.id} className="rounded-full px-2 text-xs text-muted transition hover:bg-err hover:text-nonveg" aria-label={`Remove ${i.name}`}>
                                ✕
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
            <div className="mt-4 flex items-end justify-between border-t border-dashed border-line pt-3">
              <span className="text-sm text-muted">Group total</span>
              <span className="font-display text-2xl font-extrabold tabular-nums">₹{data.total}</span>
            </div>
            {data.is_host && open ? (
              <HostCheckout id={data.group_id} disabled={data.items.length === 0} total={data.total} onDone={load} />
            ) : open ? (
              <p className="mt-3 text-center text-xs text-muted">{data.host_name} will place one order for everyone and confirm the bill.</p>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}

function ShareBox({ id, restaurant }: { id: string; restaurant: string }) {
  const toast = useToast();
  const url = typeof window === "undefined" ? `/group/${id}` : `${window.location.origin}/group/${id}`;
  const text = `Join my Twiggy group order from ${restaurant}! Pick what you want here: ${url}`;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mt-5 max-w-2xl rounded-3xl border border-white/15 bg-white/10 p-3 backdrop-blur">
      <div className="text-xs font-semibold text-white/80">Share this link with friends. They don&apos;t need an account.</div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-xl bg-black/30 px-3 py-2 text-xs text-white/90">{url}</code>
        <button
          className="btn py-2"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            toast("Link copied");
          }}
          data-cursor="Copy"
        >
          📋 Copy
        </button>
        <a className="rounded-full bg-[#25D366] px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
      </div>
    </motion.div>
  );
}

function HostCheckout({ id, disabled, total, onDone }: { id: string; disabled: boolean; total: number; onDone: () => Promise<void> }) {
  const { cart, refresh, setCheckoutOpen } = useCart();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  const hasOwnCart = (cart?.item_count ?? 0) > 0;

  async function go() {
    // Moving the group in replaces the host's own cart: ask once, inline, if there is one.
    if (hasOwnCart && !armed) {
      setArmed(true);
      return;
    }
    setBusy(true);
    const r = await fetch(`/api/groups/${encodeURIComponent(id)}/checkout`, { method: "POST" });
    const body = await r.json().catch(() => ({}));
    setBusy(false);
    setArmed(false);
    if (!r.ok) {
      toast(body.error?.message ?? "Couldn't check out", "error");
      return;
    }
    await refresh();
    await onDone();
    setCheckoutOpen(true);
  }
  return (
    <div className="mt-3">
      {armed && <p className="mb-2 rounded-xl bg-warn px-3 py-2 text-xs text-warn-fg ring-1 ring-warn-line">Your own cart will be replaced by the group&apos;s items. Tap again to continue.</p>}
      <button className="btn w-full py-3 text-base" onClick={go} disabled={disabled || busy} data-cursor="Order">
        {busy ? "Moving to your cart…" : armed ? `Yes, replace my cart · ₹${total}` : `Review & order for everyone · ₹${total}`}
      </button>
    </div>
  );
}
