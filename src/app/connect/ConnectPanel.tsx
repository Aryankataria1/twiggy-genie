"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import type { Connection } from "@/lib/oauth";
import { EXAMPLE } from "@/lib/suggestions";
import { ASSISTANTS } from "./assistants";

function CopyRow({ label, value }: { label: string; value: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <div className="mb-1.5 text-sm font-semibold">{label}</div>
      <div className="flex items-center gap-2 rounded-2xl bg-night p-2 pl-4">
        <code className="min-w-0 flex-1 break-all py-1 text-sm text-white/90">{value}</code>
        <button
          className="btn shrink-0 px-4 py-2 text-sm"
          aria-label={`Copy ${label}`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
            } catch {
              return toast("Couldn't copy. Select the text and copy it yourself.");
            }
            setCopied(true);
            toast("Copied");
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "✓ Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

function ago(iso: string): string {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  if (min < 1440) return `${Math.floor(min / 60)} h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function Connected({ list, onChange }: { list: Connection[]; onChange: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  if (list.length === 0) return null;
  return (
    <section className="card mt-6 p-5">
      <h2 className="font-bold">Connected to your account</h2>
      <ul className="mt-2 divide-y divide-line">
        {list.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <div className="truncate font-semibold">{c.name}</div>
              <div className="text-xs text-muted">{c.lastUsedAt ? `Last used ${ago(c.lastUsedAt)}` : `Added ${ago(c.connectedAt)}, not used yet`}</div>
            </div>
            <button
              className="btn-ghost shrink-0 text-sm"
              disabled={busy === c.id}
              onClick={async () => {
                setBusy(c.id);
                const r = await fetch(`/api/connections/${c.id}`, { method: "DELETE" }).catch(() => null);
                setBusy(null);
                toast(r?.ok || r?.status === 404 ? `${c.name} disconnected` : "Couldn't disconnect. Please try again.");
                onChange();
              }}
            >
              Disconnect
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** For apps that can't open a sign-in page: a key to paste. */
function ManualKey({ url, onCreated }: { url: string; onCreated: () => void }) {
  const toast = useToast();
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <details className="card mt-6 p-5">
      <summary className="cursor-pointer font-semibold">My app asks for a token or header</summary>
      <div className="mt-4 space-y-4">
        {!token ? (
          <>
            <p className="text-sm text-muted">Create a key and paste it into the app. It lasts 90 days. Anyone who has it can order as you, so keep it private.</p>
            <button
              className="btn px-5 py-2.5"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const r = await fetch("/api/tokens", { method: "POST" }).catch(() => null);
                const body = await r?.json().catch(() => null);
                setBusy(false);
                if (!body?.token) return toast("Couldn't create a key. Please try again.");
                setToken(body.token);
                onCreated();
              }}
            >
              {busy ? "Creating…" : "Create a connection key"}
            </button>
          </>
        ) : (
          <>
            <p className="rounded-2xl bg-warn p-3 text-xs text-warn-fg ring-1 ring-warn-line">This key is shown only once. Copy it now.</p>
            <CopyRow label="Twiggy link" value={url} />
            <CopyRow label="Token" value={token} />
            <CopyRow label="Or as a header" value={`Authorization: Bearer ${token}`} />
          </>
        )}
      </div>
    </details>
  );
}

export default function ConnectPanel({ url }: { url: string }) {
  const [picked, setPicked] = useState(ASSISTANTS[0].id);
  const [list, setList] = useState<Connection[]>([]);
  const a = ASSISTANTS.find((x) => x.id === picked)!;

  const refresh = useCallback(() => {
    fetch("/api/connections")
      .then((r) => r.json())
      .then((b) => b.ok && setList(b.connections))
      .catch(() => {});
  }, []);
  // People leave to approve the connection in another tab or app, so look again when they come back.
  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <div className="text-sm font-bold uppercase tracking-widest text-brand">Bring your own AI</div>
      <h1 className="mt-1 font-display text-4xl font-extrabold">Order from the assistant you already use</h1>
      <p className="mt-2 text-muted">Pick yours, add Twiggy, tap Allow. Your diet, allergies and the “ask before ordering” rule come with you.</p>

      <Connected list={list} onChange={refresh} />

      <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4" role="group" aria-label="Choose your assistant">
        {ASSISTANTS.map((x) => (
          <button
            key={x.id}
            aria-pressed={x.id === picked}
            onClick={() => setPicked(x.id)}
            className={`rounded-2xl border p-3 text-left transition ${x.id === picked ? "border-brand bg-surface ring-2 ring-brand/30" : "border-line bg-surface hover:border-brand/40"}`}
          >
            <div className="text-xl" aria-hidden>{x.icon}</div>
            <div className="mt-1 font-semibold leading-tight">{x.name}</div>
            <div className="text-xs text-muted">{x.where}</div>
          </button>
        ))}
      </div>

      <section className="card mt-4 space-y-5 p-6" aria-live="polite">
        <h2 className="font-display text-2xl font-extrabold">{a.id === "other" ? "Connect any other app" : `Connect ${a.name}`}</h2>
        {a.button && (
          <a href={a.button.href(url)} className="btn inline-flex px-7 py-3 text-base">
            {a.button.label}
          </a>
        )}
        {a.link && <CopyRow label="Your Twiggy link" value={url} />}
        {a.command && <CopyRow label="Command" value={a.command(url)} />}
        <ol className="space-y-3">
          {a.steps.map((s, i) => (
            <li key={s} className="flex gap-3 text-sm">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-white">{i + 1}</span>
              <span className="pt-0.5">{s}</span>
            </li>
          ))}
        </ol>
        {a.note && <p className="rounded-2xl bg-surface-2 p-3 text-xs text-muted">{a.note}</p>}
        <p className="border-t border-line pt-4 text-sm text-muted">
          Then just ask: <b className="text-foreground">“Order me {EXAMPLE.text} from Twiggy.”</b>
        </p>
      </section>

      <ManualKey url={url} onCreated={refresh} />
    </div>
  );
}
