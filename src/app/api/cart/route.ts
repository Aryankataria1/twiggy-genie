import { viewCart } from "@/lib/commerce/cart";
import { json, withUser } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withUser(async (_req, _user, ctx) => json(await viewCart(ctx)));
