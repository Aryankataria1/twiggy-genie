"use client";

import { useState } from "react";
import AuthLink from "@/components/AuthLink";
import AuthShell from "@/components/AuthShell";
import { safeNext } from "@/lib/next-path";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) {
      setBusy(false);
      return setError(body.error?.message ?? "Couldn't log in");
    }
    window.location.assign(safeNext(new URLSearchParams(window.location.search).get("next")));
  }

  return (
    <AuthShell
      title="Welcome back 👋"
      subtitle={
        <>
          New to Twiggy?{" "}
          <AuthLink to="/signup">Create an account</AuthLink>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm">
          <span className="mb-1.5 block font-semibold">Email</span>
          <input className="field" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-semibold">Password</span>
          <div className="relative">
            <input className="field pr-16" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full px-2.5 py-1 text-xs font-semibold text-muted hover:bg-surface-2">
              {show ? "Hide" : "Show"}
            </button>
          </div>
        </label>
        {error && <p className="rounded-xl bg-err px-3 py-2 text-sm text-nonveg">{error}</p>}
        <button className="btn w-full py-3 text-base" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </button>
      </form>
    </AuthShell>
  );
}
