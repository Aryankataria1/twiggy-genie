"use client";

import { useChat } from "@ai-sdk/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import CartPanel from "./CartPanel";
import OrderTracker from "./OrderTracker";
import ToolTrace from "./ToolTrace";
import type { CartData, OrderData, Profile } from "./types";

const CART_TOOLS = new Set(["add_to_cart", "update_cart_item", "view_cart", "preview_order", "place_order"]);

const SUGGESTIONS = [
  "Order something spicy under ₹300 that arrives in 30 minutes",
  "A light Jain lunch",
  "Chicken biryani for two",
  "Kuch meetha bhejo under 200",
];

type ToolOutput = { ok: true; data: Record<string, unknown> } | { ok: false; error: { code: string; message: string } };
type ToolPart = { type: string; state: string; input?: unknown; output?: ToolOutput; toolCallId: string };

function placedOrderId(p: ToolPart): string | null {
  if (p.type !== "tool-place_order" || p.state !== "output-available" || !p.output?.ok) return null;
  return String(p.output.data.order_id);
}

/** Tiny formatter: **bold** and line breaks. Model text is rendered as text, never as HTML. */
function RichText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((chunk, i) =>
        chunk.startsWith("**") && chunk.endsWith("**") ? <strong key={i}>{chunk.slice(2, -2)}</strong> : <Fragment key={i}>{chunk}</Fragment>,
      )}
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
  const [input, setInput] = useState("");
  const [cart, setCart] = useState<CartData | null>(null);
  const [listening, setListening] = useState(false);
  const [speak, setSpeak] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";

  const router = useRouter();


  // Refresh the cart panel whenever a cart-affecting tool finishes.
  const cartSignal = useMemo(
    () =>
      messages
        .flatMap((m) => m.parts as unknown as ToolPart[])
        .filter((p) => p.type?.startsWith("tool-") && CART_TOOLS.has(p.type.slice(5)) && p.state === "output-available").length,
    [messages],
  );
  // Runs on mount (signal 0) and after every finished cart tool.
  useEffect(() => {
    fetch("/api/cart", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((c: CartData | null) => c && setCart(c))
      .catch(() => {});
  }, [cartSignal]);

  const orderIds = useMemo(
    () =>
      messages
        .flatMap((m) => m.parts as unknown as ToolPart[])
        .map(placedOrderId)
        .filter((id): id is string => id !== null),
    [messages],
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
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
  }

  // Voice in (Web Speech API, en-IN handles Hinglish reasonably).
  function toggleMic() {
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
    const Ctor = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!Ctor) {
      alert("Voice input isn't supported in this browser. Try Chrome.");
      return;
    }
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const said = Array.from(e.results)
        .map((r) => r[0].transcript)
        .join(" ");
      send(said);
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-3 border-b border-line bg-surface px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-white font-bold">T</span>
          <div className="leading-tight">
            <div className="font-semibold">Twiggy Genie</div>
            <div className="text-[11px] text-muted">Order food by chatting</div>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2 text-xs">
          <Link href="/profile" className="btn-ghost" title="Edit profile">
            <span className="capitalize">{profile.diet}</span>
            {profile.allergens.length > 0 && <span className="text-muted">· no {profile.allergens.join(", ")}</span>}
            <span className="text-muted">· {profile.city}</span>
          </Link>
          <Link href="/connect" className="btn-ghost">
            Connect an assistant
          </Link>
          <button onClick={logout} className="btn-ghost">
            Log out
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-6xl flex-1 gap-4 overflow-hidden p-4">
        <main className="card flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {!llmReady && (
              <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                No LLM key is configured on the server. Add <code>GOOGLE_GENERATIVE_AI_API_KEY</code> to <code>.env</code> and restart.
              </div>
            )}
            {messages.length === 0 && (
              <div className="py-10 text-center">
                <div className="text-2xl font-semibold">What are you craving{profile.name ? `, ${profile.name.split(" ")[0]}` : ""}?</div>
                <p className="mt-1 text-sm text-muted">
                  Genie keeps to your {profile.diet} diet{profile.allergens.length ? ` and avoids ${profile.allergens.join(", ")}` : ""}, and always asks before ordering.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => send(s)} className="btn-ghost text-xs">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] space-y-2 ${m.role === "user" ? "items-end" : ""}`}>
                  {m.parts.map((part, i) => {
                    if (part.type === "text") {
                      if (!part.text.trim()) return null;
                      return (
                        <div
                          key={i}
                          className={`whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                            m.role === "user" ? "bg-brand text-white rounded-br-sm" : "bg-background border border-line rounded-bl-sm"
                          }`}
                        >
                          <RichText text={part.text} />
                        </div>
                      );
                    }
                    if (part.type.startsWith("tool-")) {
                      const p = part as unknown as ToolPart;
                      const name = p.type.slice(5);
                      return (
                        <div key={i} className="space-y-2">
                          <ToolTrace name={name} state={p.state} input={p.input} output={p.output} />
                          {placedOrderId(p) && p.output?.ok && (
                            <OrderTracker orderId={placedOrderId(p)!} initial={p.output.data as Partial<OrderData>} />
                          )}
                        </div>
                      );
                    }
                    return null;
                  })}
                </div>
              </div>
            ))}
            {status === "submitted" && <div className="text-sm text-muted">Genie is thinking…</div>}
            {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error.message || "Something went wrong."}</div>}
            <div ref={bottomRef} />
          </div>

          <form
            className="flex items-center gap-2 border-t border-line p-3"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <button type="button" onClick={toggleMic} className={`btn-ghost ${listening ? "border-brand text-brand" : ""}`} title="Speak">
              {listening ? "● Listening" : "🎤"}
            </button>
            <input
              className="field"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. veg biryani under ₹250, no dairy"
              autoFocus
            />
            {busy ? (
              <button type="button" onClick={() => stop()} className="btn-ghost">
                Stop
              </button>
            ) : (
              <button className="btn" disabled={!input.trim()}>
                Send
              </button>
            )}
            <button
              type="button"
              onClick={() => setSpeak((s) => !s)}
              className={`btn-ghost ${speak ? "border-brand text-brand" : ""}`}
              title="Read replies aloud"
            >
              {speak ? "🔊" : "🔈"}
            </button>
          </form>
        </main>

        <aside className="hidden w-80 shrink-0 flex-col gap-4 overflow-y-auto md:flex">
          <CartPanel cart={cart} />
          {orderIds.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold">Live orders</h2>
              {[...orderIds].reverse().map((id) => (
                <OrderTracker key={id} orderId={id} />
              ))}
            </section>
          )}
          <section className="card p-4 text-xs text-muted space-y-1">
            <div className="font-medium text-foreground">Delivering to</div>
            <div>{profile.address}</div>
            <div>
              Budget: {profile.budget ? `₹${profile.budget}` : "none"} ·{" "}
              <Link href="/profile" className="text-brand-ink underline">
                edit
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
