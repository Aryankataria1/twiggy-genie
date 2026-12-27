"use client";

import { useState } from "react";

const CAN = ["Search restaurants and menus", "Fill your cart and place orders", "See your orders, address, diet and allergies"];

export default function Consent({ params, email, destination, switchHref }: { params: Record<string, string | undefined>; email: string; destination: string; switchHref: string }) {
  const [state, setState] = useState<"idle" | "busy" | "allowed" | "cancelled">("idle");
  const [error, setError] = useState<string | null>(null);

  async function decide(allow: boolean) {
    setState("busy");
    setError(null);
    const r = await fetch("/api/oauth/decision", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ params, allow }) }).catch(() => null);
    const body = await r?.json().catch(() => null);
    if (!r?.ok || !body?.redirect) {
      setState("idle");
      setError(body?.error ?? "Something went wrong. Please try again.");
      return;
    }
    setState(allow ? "allowed" : "cancelled");
    window.location.assign(body.redirect);
  }

  if (state === "allowed" || state === "cancelled")
    return (
      <div className="card p-6 text-center" role="status">
        <div className="text-5xl">{state === "allowed" ? "✅" : "👋"}</div>
        <p className="mt-3 text-lg font-bold">{state === "allowed" ? "Almost done" : "Cancelled"}</p>
        <p className="mt-1 text-sm text-muted">Taking you back to your assistant. If nothing happens, switch to it yourself.</p>
      </div>
    );

  return (
    <div className="space-y-5">
      <div className="card p-5">
        <ul className="space-y-2.5 text-sm">
          {CAN.map((c) => (
            <li key={c} className="flex gap-2.5">
              <span className="font-bold text-veg" aria-hidden>✓</span>
              {c}
            </li>
          ))}
        </ul>
        <p className="mt-4 border-t border-line pt-4 text-sm text-muted">
          🛡 Your diet and allergy rules always apply. It never sees your password, and you can disconnect it any time.
        </p>
      </div>
      <p className="text-sm text-muted">
        Access goes to <b className="break-all text-foreground">{destination}</b>. Only allow this if you just started connecting it yourself.
      </p>
      {error && <p className="rounded-xl bg-err px-3 py-2 text-sm text-nonveg" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button className="btn-ghost" onClick={() => decide(false)} disabled={state === "busy"}>
          Cancel
        </button>
        <button className="btn flex-1 py-3 text-base" onClick={() => decide(true)} disabled={state === "busy"}>
          {state === "busy" ? "Connecting…" : "Allow"}
        </button>
      </div>
      <p className="break-all text-center text-xs text-muted">
        Signed in as {email}.{" "}
        <a href={switchHref} className="underline">
          Use another account
        </a>
      </p>
    </div>
  );
}
