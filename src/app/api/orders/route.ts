import { listOrders } from "@/lib/commerce/orders";
import { json, withUser } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withUser(async (_req, _user, ctx) => json({ orders: await listOrders(ctx, 10) }));
