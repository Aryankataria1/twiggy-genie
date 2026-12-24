import { hasLlmKey } from "@/lib/agent/genie";
import { pingDb } from "@/lib/db";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await pingDb();
    return json({ ok: true, db: process.env.DATABASE_URL ? "postgres" : "pglite", llm: hasLlmKey() });
  } catch (e) {
    return json({ ok: false, error: String(e) }, { status: 503 });
  }
}
