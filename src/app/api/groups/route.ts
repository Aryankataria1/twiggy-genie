import { createGroup } from "@/lib/commerce/groups";
import { json, readJson, withUser } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Host starts a group order for one restaurant; the returned id is the share link. */
export const POST = withUser(async (req, _user, ctx) => {
  const body = await readJson<{ restaurant_id?: string }>(req);
  return json(await createGroup(ctx, body.restaurant_id ?? ""), { status: 201 });
});
