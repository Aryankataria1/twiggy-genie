import { json, withUser } from "@/lib/http";
import { weatherFor } from "@/lib/weather";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The current weather in the signed-in user's city and a matching dish idea (null if unavailable). */
export const GET = withUser(async (_req, user) => json({ hint: await weatherFor(user.city) }));
