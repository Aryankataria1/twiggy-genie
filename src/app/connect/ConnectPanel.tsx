"use client";

import Link from "next/link";
import { useState } from "react";
import AuthShell from "@/components/AuthShell";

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
        {
          mcpServers: {
            twiggy: { command: "npx", args: ["-y", "mcp-remote", url, "--header", "Authorization:${TWIGGY_AUTH}"], env: { TWIGGY_AUTH: `Bearer ${token}` } },
          },
        },
        null,
        2,
      )
    : "";

  return (
    <AuthShell
      title="Connect an AI assistant"
      subtitle={
        <>
          Order from Claude Desktop, Cursor or MCP Inspector with the same tools Genie uses.{" "}
          <Link href="/" className="text-brand-ink underline">
            Back to Genie
          </Link>
        </>
      }
    >
      {!token ? (
        <button className="btn w-full" onClick={create} disabled={busy}>
          {busy ? "Creating…" : "Create a personal MCP token"}
        </button>
      ) : (
        <div className="space-y-4 text-sm">
          <div>
            <div className="font-medium">MCP endpoint (Streamable HTTP)</div>
            <code className="mt-1 block break-all rounded-md bg-background p-2 font-mono text-xs">{url}</code>
          </div>
          <div>
            <div className="font-medium">Bearer token (shown once, valid 90 days)</div>
            <code className="mt-1 block break-all rounded-md bg-background p-2 font-mono text-xs">{token}</code>
          </div>
          <div>
            <div className="font-medium">Claude Desktop: claude_desktop_config.json</div>
            <pre className="mt-1 overflow-auto rounded-md bg-background p-2 font-mono text-[11px]">{config}</pre>
          </div>
          <p className="text-xs text-muted">
            MCP Inspector: <code>npx @modelcontextprotocol/inspector</code> → Transport “Streamable HTTP” → URL above → Authentication header{" "}
            <code>Authorization: Bearer &lt;token&gt;</code>.
          </p>
        </div>
      )}
    </AuthShell>
  );
}
