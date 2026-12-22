import { getMenu } from "@/lib/commerce/catalog";
import { json, withUser } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withUser<{ id: string }>(async (_req, _user, ctx, params) => json(await getMenu(ctx, params.id)));
