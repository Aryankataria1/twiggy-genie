"use client";

import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { useState } from "react";
import ProfileFields, { toPayload, type ProfileState } from "@/components/ProfileFields";
import type { Profile } from "@/components/types";
import { ThemePicker } from "@/components/ui/Theme";
import { useToast } from "@/components/ui/Toast";

export default function ProfileEditor({ profile }: { profile: Profile }) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState<ProfileState>({
    name: profile.name,
    city: profile.city,
    address: profile.address,
    diet: profile.diet,
    allergens: profile.allergens,
    budget: profile.budget ? String(profile.budget) : "",
  });
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await fetch("/api/me", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(toPayload(state)) });
    const body = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      toast("Profile saved. Genie and your connected assistants use it from now on.");
      router.refresh();
    } else toast(body.error?.message ?? "Couldn't save", "error");
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-4">
          <div className="grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-brand to-brand-2 font-display text-2xl font-extrabold uppercase text-white shadow-lg">
            {(profile.name || profile.email || "?").slice(0, 1)}
          </div>
          <div>
            <h1 className="font-display text-3xl font-extrabold">Your food profile</h1>
            <p className="text-sm text-muted">{profile.email}</p>
          </div>
        </div>
        <div className="mt-6 rounded-3xl bg-veg/10 p-4 text-sm text-ok-fg ring-1 ring-veg/20">
          🛡 These rules are checked by Twiggy&apos;s servers on every search, cart change and order: in this app, in Genie, and in any assistant you connect.
        </div>
        <form onSubmit={save} className="card mt-6 space-y-6 p-6 md:p-8">
          <ProfileFields value={state} onChange={setState} />
          <div>
            <div className="mb-2 text-sm font-semibold">Appearance</div>
            <div className="max-w-xs">
              <ThemePicker />
            </div>
          </div>
          <button className="btn w-full py-3 text-base" disabled={busy}>
            {busy ? "Saving…" : "Save profile"}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
