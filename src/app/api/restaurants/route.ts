import { searchRestaurants, type SearchParams } from "@/lib/commerce/catalog";
import { json, withUser } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const num = (v: string | null) => (v === null || v === "" ? undefined : Number(v));

/** GET /api/restaurants?query=&cuisine=&veg_only=&max_price=&min_rating=&max_eta_minutes=&sort= */
export const GET = withUser(async (req, _user, ctx) => {
  const q = new URL(req.url).searchParams;
  const params: SearchParams = {
    query: q.get("query") ?? undefined,
    cuisine: q.get("cuisine") ?? undefined,
    city: q.get("city") ?? undefined,
    veg_only: q.get("veg_only") === "true" || undefined,
    max_price: num(q.get("max_price")),
    min_rating: num(q.get("min_rating")),
    max_eta_minutes: num(q.get("max_eta_minutes")),
    min_spice: num(q.get("min_spice")),
    max_spice: num(q.get("max_spice")),
    include_closed: q.get("include_closed") === "true" || undefined,
    sort: (q.get("sort") as SearchParams["sort"]) ?? undefined,
    limit: num(q.get("limit")),
  };
  return json(await searchRestaurants(ctx, params));
});
