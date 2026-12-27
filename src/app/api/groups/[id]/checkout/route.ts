import { checkoutGroup } from "@/lib/commerce/groups";
import { json, withUser } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Host only: moves everyone's items into the host's cart; the normal preview → place checkout follows. */
export const POST = withUser<{ id: string }>(async (_req, _user, ctx, { id }) => json(await checkoutGroup(ctx, id)));
