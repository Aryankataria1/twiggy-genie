import { addGroupItem, type FriendItemInput } from "@/lib/commerce/groups";
import { errorResponse, json, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A friend adds a dish. It is checked against the host's diet and allergies and the friend's own. */
export async function POST(req: Request, { params }: RouteContext<"/api/groups/[id]/items">) {
  try {
    const { id } = await params;
    return json(await addGroupItem(id, await readJson<FriendItemInput>(req)), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
