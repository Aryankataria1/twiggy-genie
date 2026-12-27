import { json, withUser } from "@/lib/http";
import { listConnections } from "@/lib/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withUser(async (_req, user) => json({ ok: true, connections: await listConnections(user.id) }));
