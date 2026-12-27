import { authenticate } from "@/lib/auth";
import { groupView } from "@/lib/commerce/groups";
import { errorResponse, json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Anyone with the link can see the group (no account needed). */
export async function GET(req: Request, { params }: RouteContext<"/api/groups/[id]">) {
  try {
    const { id } = await params;
    const user = await authenticate(req).catch(() => null);
    const memberKey = new URL(req.url).searchParams.get("member_key") ?? undefined;
    return json(await groupView(id, { userId: user?.id, memberKey }));
  } catch (e) {
    return errorResponse(e);
  }
}
