"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useToast } from "@/components/ui/Toast";

function CopyBlock({ label, value, mono = true, small = false }: { label: string; value: string; mono?: boolean; small?: boolean }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-sm font-semibold">{label}</span>
        <button
          className="rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold transition hover:bg-line"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            toast(`${label} copied`);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "✓ Copied" : "Copy"}
        </button>
      </div>
      <pre className={`overflow-x-auto whitespace-pre-wrap break-all rounded-2xl bg-night p-4 text-white/85 ${mono ? "font-mono" : ""} ${small ? "text-[11px]" : "text-xs"}`}>{value}</pre>
    </div>
  );
}

export default function ConnectPanel() {
  const [token, setToken] = useState<string | null>(null);
  const [url, setUrl] = useState<string>("");
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    const r = await fetch("/api/tokens", { method: "POST" });
    const body = await r.json();
    setBusy(false);
    if (r.ok) {
      setToken(body.token);
      setUrl(body.mcp_url);
    }
  }

  const config = token
    ? JSON.stringify(
        { mcpServers: { twiggy: { command: "npx", args: ["-y", "mcp-remote", url, "--header", "Authorization:${TWIGGY_AUTH}"], env: { TWIGGY_AUTH: `Bearer ${token}` } } } },
        null,
        2,
      )
    : "";

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <div className="text-sm font-bold uppercase tracking-widest text-brand">Bring your own AI</div>
        <h1 className="mt-1 font-display text-4xl font-extrabold">Order from Claude, ChatGPT or Cursor</h1>
        <p className="mt-2 text-muted">
          Twiggy is an MCP server. Connect any MCP-capable assistant and it gets the same tools Genie uses, with your diet, allergies and the
          confirm-before-ordering rule enforced.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            ["1", "Create a key", "A personal token, valid 90 days."],
            ["2", "Paste the config", "Into Claude Desktop or Cursor."],
            ["3", "Just ask", "“Order me a veg biryani under ₹250.”"],
          ].map(([n, t, d]) => (
            <div key={n} className="card p-4">
              <div className="grid h-8 w-8 place-items-center rounded-full bg-brand font-bold text-white">{n}</div>
              <div className="mt-2 font-semibold">{t}</div>
              <div className="text-xs text-muted">{d}</div>
            </div>
          ))}
        </div>

        <div className="card mt-6 p-6">
          <AnimatePresence mode="wait">
            {!token ? (
              <motion.div key="a" exit={{ opacity: 0 }} className="text-center">
                <div className="text-5xl">🔌</div>
                <button className="btn mt-4 px-7 py-3 text-base" onClick={create} disabled={busy} data-cursor="Key">
                  {busy ? "Creating…" : "Create my connection key"}
                </button>
                <p className="mt-2 text-xs text-muted">Anyone with this key can order as you, so keep it private.</p>
              </motion.div>
            ) : (
              <motion.div key="b" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
                <div className="rounded-2xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">This key is shown only once. Copy it now.</div>
                <CopyBlock label="MCP endpoint" value={url} />
                <CopyBlock label="Bearer token" value={token} />
                <CopyBlock label="Claude Desktop config" value={config} small />
                <p className="text-xs text-muted">
                  In Claude Desktop: Settings → Developer → Edit Config, paste, then restart. MCP Inspector: run <code className="rounded bg-surface-2 px-1">npx @modelcontextprotocol/inspector</code>,
                  pick “Streamable HTTP”, use the endpoint, and add the header <code className="rounded bg-surface-2 px-1">Authorization: Bearer …</code>.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
