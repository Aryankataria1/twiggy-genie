"use client";

import Link from "next/link";
import { useState } from "react";
import AuthShell from "@/components/AuthShell";
import ProfileFields, { toPayload, type ProfileState } from "@/components/ProfileFields";
import type { Profile } from "@/components/types";

export default function ProfileEditor({ profile }: { profile: Profile }) {
  const [state, setState] = useState<ProfileState>({
    name: profile.name,
    city: profile.city,
    address: profile.address,
    diet: profile.diet,
    allergens: profile.allergens,
    budget: profile.budget ? String(profile.budget) : "",
  });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await fetch("/api/me", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(toPayload(state)) });
    const body = await r.json();
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: "Saved. Genie and your MCP clients use this profile from now on." } : { ok: false, text: body.error?.message ?? "Couldn't save" });
  }

  return (
    <AuthShell
      title="Your profile"
      subtitle={
        <>
          Every tool call applies these rules in code.{" "}
          <Link href="/" className="text-brand-ink underline">
            Back to Genie
          </Link>
        </>
      }
    >
      <form onSubmit={save} className="space-y-4">
        <ProfileFields value={state} onChange={setState} />
        {msg && <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
        <button className="btn w-full" disabled={busy}>
          {busy ? "Saving…" : "Save profile"}
        </button>
      </form>
    </AuthShell>
  );
}
