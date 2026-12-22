"use client";

import { useChat } from "@ai-sdk/react";
import { AnimatePresence, motion } from "motion/react";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useCart } from "./cart/CartContext";
import QtyButton from "./cart/QtyButton";
import { DishTile, type DishLite } from "./food/Cards";
import { Magnetic } from "./fx/Motion";
import OrderTracker from "./OrderTracker";
import ToolTrace, { type ToolOutput } from "./ToolTrace";
import type { OrderData, Profile } from "./types";
import { FoodImg, VegMark } from "./ui/Food";

const CART_TOOLS = new Set(["add_to_cart", "update_cart_item", "view_cart", "preview_order", "place_order"]);

const SUGGESTIONS = [
  { text: "Something spicy under ₹300 that arrives in 30 minutes", dish: "Chilli Paneer", tag: "🌶 Spicy & quick" },
  { text: "A light, healthy lunch", dish: "Paneer Tikka Salad", tag: "🥗 Light" },
  { text: "Biryani for two under ₹600", dish: "Veg Dum Biryani", tag: "🍛 Sharing" },
  { text: "Kuch meetha bhejo under 200", dish: "Gulab Jamun", tag: "🍮 Hinglish" },
];

type ToolPart = { type: string; state: string; input?: unknown; output?: ToolOutput; toolCallId: string };

function placedOrder(p: ToolPart): OrderData | null {
  if (p.type !== "tool-place_order" || p.state !== "output-available" || !p.output?.ok) return null;
  return p.output.data as unknown as OrderData;
}

/** Model text is rendered as text (never HTML): **bold**, bullet lines and line breaks. */
function RichText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, li) => {
        const bullet = /^\s*[*-]\s+/.test(line);
        const content = line.replace(/^\s*[*-]\s+/, "");
        const inline = content.split(/(\*\*[^*]+\*\*)/g).map((chunk, i) =>
          chunk.startsWith("**") && chunk.endsWith("**") ? <strong key={i}>{chunk.slice(2, -2)}</strong> : <Fragment key={i}>{chunk}</Fragment>,
        );
        if (bullet)
          return (
            <div key={li} className="flex gap-2 pl-1">
              <span className="text-brand">•</span>
              <span>{inline}</span>
            </div>
          );
        return line.trim() ? <div key={li}>{inline}</div> : <div key={li} className="h-2" />;
      })}
    </>
  );
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function GenieApp({ profile, llmReady }: { profile: Profile; llmReady: boolean }) {
  const { messages, sendMessage, status, error, stop } = useChat();
  const { cart, refresh, setOpen } = useCart();
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [speak, setSpeak] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";

  // Keep the cart (header badge, sidebar, drawer) in sync whenever Genie changes it.
  const cartSignal = useMemo(
    () =>
      messages
        .flatMap((m) => m.parts as unknown as ToolPart[])
        .filter((p) => p.type?.startsWith("tool-") && CART_TOOLS.has(p.type.slice(5)) && p.state === "output-available").length,
    [messages],
  );
  useEffect(() => {
    if (cartSignal > 0) void refresh();
  }, [cartSignal, refresh]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  // Voice out: read Genie's final reply aloud.
  const lastSpoken = useRef<string | null>(null);
  useEffect(() => {
    if (!speak || status !== "ready") return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant" || lastSpoken.current === last.id) return;
    lastSpoken.current = last.id;
    const text = last.parts
      .filter((p) => p.type === "text")
      .map((p) => (p as { text: string }).text)
      .join(" ")
      .replace(/\*\*/g, "");
    if (text && "speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-IN";
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    }
  }, [messages, status, speak]);

  function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    void sendMessage({ text: t });
    setInput("");
    document.getElementById("genie-input")?.focus();
  }

  function toggleMic() {
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    const Ctor = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!Ctor) {
      alert("Voice input isn't supported in this browser. Try Chrome or Edge.");
      return;
    }
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => send(Array.from(e.results).map((r) => r[0].transcript).join(" "));
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  // Quick replies after a preview: the user's "yes" is what unlocks place_order in code.
  const last = messages[messages.length - 1];
  const lastParts = (last?.parts ?? []) as unknown as ToolPart[];
  const awaitingYes =
    status === "ready" &&
    last?.role === "assistant" &&
    lastParts.some((p) => (p.type === "tool-preview_order" && p.output?.ok) || (p.type === "tool-place_order" && p.output && !p.output.ok && p.output.error.code === "RECONFIRMATION_REQUIRED"));
  const lastText = lastParts
    .filter((p) => p.type === "text")
    .map((p) => (p as unknown as { text: string }).text)
    .join(" ");
  const askedQuestion = status === "ready" && last?.role === "assistant" && /\?\s*$/.test(lastText.trim()) && !awaitingYes;

  return (
    <div className="mx-auto flex h-full max-w-7xl gap-6 px-0 md:px-6 md:py-5">
      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden md:rounded-[32px] md:border md:border-line md:bg-surface/60 md:shadow-[0_30px_80px_-40px_rgb(120_60_20/0.35)]">
        <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-6 md:px-8">
          {!llmReady && (
            <div className="mb-4 rounded-2xl bg-warn p-3 text-sm text-warn-fg ring-1 ring-warn-line">
              Genie&apos;s AI key isn&apos;t configured on this server. You can still browse and order from <a className="underline" href="/explore">Explore</a>.
            </div>
          )}

          {messages.length === 0 ? (
            <EmptyState profile={profile} onPick={send} />
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.map((m, i) => (
                <Message
                  key={m.id}
                  role={m.role}
                  parts={m.parts as unknown as ToolPart[]}
                  onYes={i === messages.length - 1 && status === "ready" ? () => send("Yes, place it") : undefined}
                />
              ))}
              {status === "submitted" && <Thinking />}
              {error && (
                <div className="rounded-2xl bg-err p-4 text-sm text-nonveg ring-1 ring-err-line">
                  {/quota|busy|429/i.test(error.message)
                    ? "Genie is getting a lot of requests right now. Please try again in a minute, or browse in Explore."
                    : error.message || "Something went wrong. Please try again."}
                </div>
              )}
            </div>
          )}
        </div>

        {/* composer */}
        <div className="border-t border-line/70 bg-background/80 px-3 pb-3 pt-2 backdrop-blur-xl md:bg-transparent md:px-6 md:pb-5">
          <div className="mx-auto max-w-3xl">
            <AnimatePresence>
              {(awaitingYes || askedQuestion) && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="no-scrollbar mb-2 flex gap-2 overflow-x-auto">
                  {awaitingYes ? (
                    <>
                      <button className="btn shrink-0 py-2" onClick={() => send("Yes, place it")} data-cursor="Yes!">
                        ✅ Yes, place it
                      </button>
                      <button className="chip shrink-0 py-2 text-sm" onClick={() => send("Make it two")}>
                        ✌️ Make it two
                      </button>
                      <button className="chip shrink-0 py-2 text-sm" onClick={() => send("Swap it for something less spicy")}>
                        😌 Less spicy
                      </button>
                      <button className="chip shrink-0 py-2 text-sm" onClick={() => send("No, don't order yet")}>
                        ✋ Not yet
                      </button>
                    </>
                  ) : (
                    ["Yes please", "Show me other options", "You pick for me"].map((q) => (
                      <button key={q} className="chip shrink-0 py-2 text-sm" onClick={() => send(q)}>
                        {q}
                      </button>
                    ))
                  )}
                </motion.div>
              )}
            </AnimatePresence>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="flex items-end gap-2 rounded-[28px] border border-line bg-surface p-2 shadow-[0_10px_40px_-16px_rgb(120_60_20/0.35)] transition focus-within:border-brand/60 focus-within:ring-4 focus-within:ring-brand/10"
            >
              <button
                type="button"
                onClick={toggleMic}
                className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-full text-lg transition ${listening ? "bg-brand text-white" : "bg-surface-2 hover:bg-line"}`}
                aria-label={listening ? "Stop listening" : "Speak your order"}
                data-cursor={listening ? "Stop" : "Talk"}
              >
                {listening && <span className="absolute inset-0 animate-ping rounded-full bg-brand/40" />}
                🎤
              </button>
              <textarea
                id="genie-input"
                rows={1}
                className="no-scrollbar max-h-32 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-[15px] outline-none [field-sizing:content] placeholder:truncate placeholder:text-muted/70"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                placeholder={listening ? "Listening…" : "Ask for anything… e.g. veg biryani under ₹250"}
                aria-label="Message Genie"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setSpeak((s) => !s)}
                className={`hidden h-11 w-11 shrink-0 place-items-center rounded-full text-lg transition sm:grid ${speak ? "bg-brand/10 text-brand" : "hover:bg-surface-2"}`}
                aria-label={speak ? "Stop reading replies aloud" : "Read replies aloud"}
                title="Read replies aloud"
              >
                {speak ? "🔊" : "🔈"}
              </button>
              {busy ? (
                <button type="button" onClick={() => stop()} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-night text-white" aria-label="Stop">
                  ■
                </button>
              ) : (
                <Magnetic strength={0.25}>
                  <motion.button whileTap={{ scale: 0.9 }} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-lg text-white shadow-[0_8px_20px_-6px_rgb(255_90_31/0.9)] disabled:opacity-40 disabled:shadow-none" disabled={!input.trim()} aria-label="Send" data-cursor="Send">
                    ↑
                  </motion.button>
                </Magnetic>
              )}
            </form>
            <p className="mt-1.5 text-center text-[10px] text-muted">
              Genie only shows food that fits your profile and always asks before ordering.
            </p>
          </div>
        </div>
      </main>

      {/* live cart (desktop) */}
      <aside className="hidden w-[340px] shrink-0 flex-col gap-4 overflow-y-auto lg:flex">
        <div className="rounded-[28px] border border-line bg-surface p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Live cart</h2>
            {cart && cart.item_count > 0 && <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold">{cart.item_count} {cart.item_count === 1 ? "item" : "items"}</span>}
          </div>
          {!cart || cart.items.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted">
              <div className="text-4xl">🛍️</div>
              <p className="mt-2">Dishes Genie adds show up here.</p>
            </div>
          ) : (
            <>
              <div className="mt-1 text-xs text-muted">{cart.restaurant?.name}</div>
              <ul className="mt-3 space-y-2">
                <AnimatePresence initial={false}>
                  {cart.items.map((i) => (
                    <motion.li key={i.dish_id} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="flex items-center gap-2.5">
                      <FoodImg name={i.name} width={120} className="h-11 w-11 shrink-0 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 text-sm font-medium">
                          <VegMark type={i.veg_type} size={11} />
                          <span className="truncate">{i.name}</span>
                        </div>
                        <div className="text-xs text-muted tabular-nums">₹{i.line_total}</div>
                      </div>
                      <QtyButton dishId={i.dish_id} name={i.name} size="sm" />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
              <div className="mt-4 flex items-end justify-between border-t border-dashed border-line pt-3">
                <span className="text-sm text-muted">Total {cart.eta_minutes ? `· 🛵 ${cart.eta_minutes} min` : ""}</span>
                <motion.span key={cart.total} initial={{ scale: 1.25, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} className="font-display text-foreground text-2xl font-extrabold tabular-nums">
                  ₹{cart.total}
                </motion.span>
              </div>
              <button className="btn mt-3 w-full" onClick={() => setOpen(true)}>
                Open cart
              </button>
            </>
          )}
        </div>
        <div className="rounded-[28px] border border-line bg-surface p-5 text-sm">
          <div className="font-semibold">Genie is keeping you safe</div>
          <ul className="mt-2 space-y-1.5 text-xs text-muted">
            <li>
              🥗 Diet: <b className="capitalize text-foreground">{profile.diet}</b>
            </li>
            <li>
              🛡 Avoiding: <b className="text-foreground">{profile.allergens.length ? profile.allergens.join(", ").replace("_", " ") : "nothing"}</b>
            </li>
            <li>
              💰 Budget: <b className="text-foreground">{profile.budget ? `₹${profile.budget}` : "none"}</b>
            </li>
            <li>📍 {profile.address}</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ pieces */

function EmptyState({ profile, onPick }: { profile: Profile; onPick: (t: string) => void }) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center pt-4 text-center md:pt-10">
      <motion.div
        className="relative grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-brand to-brand-2 text-5xl shadow-[0_20px_60px_-10px_rgb(255_90_31/0.7)]"
        animate={{ y: [0, -8, 0], rotate: [0, 3, -3, 0] }}
        transition={{ repeat: Infinity, duration: 5, ease: "easeInOut" }}
      >
        <span className="absolute inset-0 animate-spin-slow rounded-full border-2 border-dashed border-white/40" />
        🧞
      </motion.div>
      <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-6 font-display text-3xl font-extrabold md:text-5xl">
        What are you craving{profile.name ? `, ${profile.name.split(" ")[0]}` : ""}?
      </motion.h1>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }} className="mt-2 max-w-lg text-muted">
        Type or speak, in English or Hinglish. I&apos;ll keep to your <b className="capitalize text-foreground">{profile.diet}</b> diet
        {profile.allergens.length ? (
          <>
            , avoid <b className="text-foreground">{profile.allergens.join(", ").replace("_", " ")}</b>
          </>
        ) : null}{" "}
        and ask before ordering.
      </motion.p>
      <div className="mt-8 grid w-full gap-3 sm:grid-cols-2">
        {SUGGESTIONS.map((s, i) => (
          <motion.button
            key={s.text}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 + i * 0.07 }}
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onPick(s.text)}
            data-cursor="Ask"
            className="spotlight group flex items-center gap-3 overflow-hidden rounded-3xl border border-line bg-surface p-2.5 text-left shadow-sm transition hover:border-brand/40 hover:shadow-lg"
          >
            <FoodImg name={s.dish} width={200} className="h-16 w-16 shrink-0 rounded-2xl transition duration-500 group-hover:scale-110" />
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-brand">{s.tag}</div>
              <div className="text-sm font-semibold leading-snug">{s.text}</div>
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
}

function Thinking() {
  return (
    <div className="flex items-center gap-3">
      <Avatar />
      <div className="flex gap-1 rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3">
        {[0, 1, 2].map((d) => (
          <motion.span key={d} className="h-2 w-2 rounded-full bg-brand/70" animate={{ y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 0.8, delay: d * 0.15 }} />
        ))}
      </div>
    </div>
  );
}

function Avatar() {
  return <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand to-brand-2 text-base shadow-md">🧞</span>;
}

function Message({ role, parts, onYes }: { role: string; parts: ToolPart[]; onYes?: () => void }) {
  if (role === "user") {
    const text = parts
      .filter((p) => p.type === "text")
      .map((p) => (p as unknown as { text: string }).text)
      .join(" ");
    return (
      <motion.div initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="flex justify-end">
        <div className="max-w-[85%] rounded-3xl rounded-br-md bg-gradient-to-br from-brand to-[#ff7a3d] px-4 py-2.5 text-[15px] text-white shadow-[0_10px_30px_-12px_rgb(255_90_31/0.8)]">{text}</div>
      </motion.div>
    );
  }

  const tools = parts.filter((p) => p.type.startsWith("tool-"));
  // Show one dish carousel per reply: from the last search or menu read.
  const lastBrowse = [...tools].reverse().find((p) => (p.type === "tool-search_restaurants" || p.type === "tool-get_menu") && p.output?.ok);
  const preview = [...tools].reverse().find((p) => p.type === "tool-preview_order" && p.output?.ok);
  const order = tools.map(placedOrder).find(Boolean);

  const blocks: ReactNode[] = [];
  parts.forEach((p, i) => {
    if (p.type === "text") {
      const t = (p as unknown as { text: string }).text;
      if (t.trim())
        blocks.push(
          <motion.div key={`t${i}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-1 rounded-3xl rounded-bl-md border border-line bg-surface px-4 py-3 text-[15px] leading-relaxed shadow-sm">
            <RichText text={t} />
          </motion.div>,
        );
    }
  });

  return (
    <div className="flex gap-3">
      <Avatar />
      <div className="min-w-0 flex-1 space-y-2.5">
        {tools.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {tools.map((p) => (
              <ToolTrace key={p.toolCallId} name={p.type.slice(5)} state={p.state} input={p.input} output={p.output} />
            ))}
          </div>
        )}
        {lastBrowse && <DishCarousel part={lastBrowse} />}
        {blocks}
        {preview && !order && <Receipt data={preview.output!.ok ? (preview.output!.data as unknown as ReceiptData) : null} onYes={onYes} />}
        {order && <OrderTracker orderId={order.order_id} initial={order} />}
      </div>
    </div>
  );
}

function DishCarousel({ part }: { part: ToolPart }) {
  if (!part.output?.ok) return null;
  const d = part.output.data as Record<string, unknown>;
  let items: { dish: DishLite; restaurant: string; rid: string }[] = [];
  if (part.type === "tool-search_restaurants") {
    const rs = (d.restaurants as { id: string; name: string; matching_dishes: DishLite[] }[]) ?? [];
    items = rs.flatMap((r) => r.matching_dishes.slice(0, 2).map((dish) => ({ dish, restaurant: r.name, rid: r.id }))).slice(0, 8);
  } else {
    const r = d.restaurant as { id: string; name: string };
    items = ((d.dishes as DishLite[]) ?? [])
      .filter((x) => x.safe_for_you !== false)
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 8)
      .map((dish) => ({ dish, restaurant: r.name, rid: r.id }));
  }
  if (!items.length) return null;
  return (
    <div className="no-scrollbar -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
      {items.map((it) => (
        <DishTile key={it.dish.id} d={it.dish} restaurant={it.restaurant} restaurantId={it.rid} />
      ))}
    </div>
  );
}

interface ReceiptData {
  restaurant: { name: string };
  items: { dish_id: string; name: string; quantity: number; line_total: number }[];
  total: number;
  eta_minutes: number;
  delivery_address: string;
  requires_reconfirmation: boolean;
  reconfirmation_reason: string | null;
}

function Receipt({ data, onYes }: { data: ReceiptData | null; onYes?: () => void }) {
  if (!data) return null;
  return (
    <motion.div initial={{ opacity: 0, y: 10, rotate: -1 }} animate={{ opacity: 1, y: 0, rotate: 0 }} className="max-w-sm overflow-hidden rounded-3xl border border-line bg-surface shadow-lg">
      <div className="bg-gradient-to-r from-brand to-brand-2 px-4 py-3 text-white">
        <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">Your order preview</div>
        <div className="font-display text-lg font-bold">{data.restaurant.name}</div>
      </div>
      <ul className="space-y-2 p-4">
        {data.items.map((i) => (
          <li key={i.dish_id} className="flex items-center gap-2.5 text-sm">
            <FoodImg name={i.name} width={100} className="h-9 w-9 shrink-0 rounded-lg" />
            <span className="flex-1 truncate">
              {i.name} <span className="text-muted">× {i.quantity}</span>
            </span>
            <span className="font-semibold tabular-nums">₹{i.line_total}</span>
          </li>
        ))}
      </ul>
      <div className="border-t border-dashed border-line px-4 py-3 text-sm">
        <div className="flex justify-between">
          <span className="text-muted">Total · 🛵 ~{data.eta_minutes} min</span>
          <span className="font-display text-xl font-extrabold">₹{data.total}</span>
        </div>
        <div className="mt-1 truncate text-xs text-muted">📍 {data.delivery_address}</div>
        {data.requires_reconfirmation && <div className="mt-2 rounded-xl bg-warn px-2.5 py-1.5 text-xs text-warn-fg">Big order: Genie will ask you twice.</div>}
      </div>
      {onYes && (
        <div className="px-4 pb-4">
          <button className="btn w-full" onClick={onYes} data-cursor="Yes!">
            ✅ Yes, place it
          </button>
        </div>
      )}
    </motion.div>
  );
}
