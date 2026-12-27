"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "../ui/Toast";

/** Opens a group order for this restaurant and goes to its share page. */
export default function StartGroupButton({ restaurantId }: { restaurantId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function start() {
    setBusy(true);
    const r = await fetch("/api/groups", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ restaurant_id: restaurantId }) });
    const body = await r.json().catch(() => ({}));
    if (r.ok) router.push(`/group/${body.group_id}`);
    else {
      setBusy(false);
      toast(body.error?.message ?? "Couldn't start a group order", "error");
    }
  }
  return (
    <button
      onClick={start}
      disabled={busy}
      data-cursor="Group"
      className="flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white shadow-lg transition hover:bg-brand-ink disabled:opacity-60"
    >
      👥 {busy ? "Starting…" : "Group order"}
    </button>
  );
}
