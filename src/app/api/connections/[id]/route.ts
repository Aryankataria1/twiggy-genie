import { json, withUser } from "@/lib/http";
import { disconnect } from "@/lib/oauth";

export const runtime = "nodejs";

export const DELETE = withUser<{ id: string }>(async (_req, user, _ctx, { id }) => {
  const ok = await disconnect(user.id, id);
  return json({ ok }, { status: ok ? 200 : 404 });
});
