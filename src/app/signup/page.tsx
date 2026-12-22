"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import AuthShell from "@/components/AuthShell";
import ProfileFields, { toPayload, type ProfileState } from "@/components/ProfileFields";

export default function SignupPage() {
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [profile, setProfile] = useState<ProfileState>({ name: "", city: "Bengaluru", address: "", diet: "veg", allergens: [], budget: "500" });
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (step === 1) {
      setStep(2);
      return;
    }
    setBusy(true);
    setError(null);
    const r = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, ...toPayload(profile) }),
    });
    const body = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) {
      setError(body.error?.message ?? "Couldn't sign up");
      if (/email|password/i.test(body.error?.message ?? "")) setStep(1);
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <AuthShell
      title={step === 1 ? "Create your account" : "Tell Genie how you eat"}
      subtitle={
        step === 1 ? (
          <>
            Already have one?{" "}
            <Link href="/login" className="font-semibold text-brand-ink underline">
              Log in
            </Link>
          </>
        ) : (
          "Used to keep every suggestion safe for you. You can change it any time."
        )
      }
    >
      <div className="mb-6 flex items-center gap-2" aria-label={`Step ${step} of 2`}>
        {[1, 2].map((n) => (
          <div key={n} className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
            <motion.div className="h-full bg-brand" initial={false} animate={{ width: step >= n ? "100%" : "0%" }} transition={{ duration: 0.4 }} />
          </div>
        ))}
      </div>
      <form onSubmit={submit}>
        <AnimatePresence mode="wait" initial={false}>
          {step === 1 ? (
            <motion.div key="1" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-4">
              <label className="block text-sm">
                <span className="mb-1.5 block font-semibold">Email</span>
                <input className="field" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-semibold">Password</span>
                <div className="relative">
                  <input
                    className="field pr-16"
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    required
                  />
                  <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full px-2.5 py-1 text-xs font-semibold text-muted hover:bg-surface-2">
                    {show ? "Hide" : "Show"}
                  </button>
                </div>
              </label>
              {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-nonveg">{error}</p>}
              <button className="btn w-full py-3 text-base" data-cursor="Next">
                Continue →
              </button>
            </motion.div>
          ) : (
            <motion.div key="2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="space-y-6">
              <ProfileFields value={profile} onChange={setProfile} />
              {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-nonveg">{error}</p>}
              <div className="flex gap-2">
                <button type="button" className="btn-ghost" onClick={() => setStep(1)}>
                  ← Back
                </button>
                <button className="btn flex-1 py-3 text-base" disabled={busy} data-cursor="Yum">
                  {busy ? "Setting up…" : "Start ordering ✨"}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>
    </AuthShell>
  );
}
