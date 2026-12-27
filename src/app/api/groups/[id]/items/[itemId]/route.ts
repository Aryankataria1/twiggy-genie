import { authenticate } from "@/lib/auth";
import { removeGroupItem } from "@/lib/commerce/groups";
import { errorResponse, json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Remove a line: its author (by member_key) or the host. */
export async function DELETE(req: Request, { params }: RouteContext<"/api/groups/[id]/items/[itemId]">) {
  try {
    const { id, itemId } = await params;
    const user = await authenticate(req).catch(() => null);
    const memberKey = new URL(req.url).searchParams.get("member_key") ?? undefined;
    return json(await removeGroupItem(id, itemId, { memberKey, userId: user?.id }));
  } catch (e) {
    return errorResponse(e);
  }
}
