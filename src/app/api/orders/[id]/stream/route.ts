import { trackOrder } from "@/lib/commerce/orders";
import { withUser } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** G3: Server-Sent Events with live order status. Emits on every change; closes when delivered/cancelled. */
export const GET = withUser<{ id: string }>(async (req, _user, ctx, params) => {
  const first = await trackOrder(ctx, params.id); // 404s before we open the stream
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let last = "";
      let closed = false;
      const send = (data: unknown) => controller.enqueue(encoder.encode(`event: status\ndata: ${JSON.stringify(data)}\n\n`));
      req.signal.addEventListener("abort", () => {
        closed = true;
      });
      let current = first;
      const deadline = Date.now() + 280_000;
      while (!closed && Date.now() < deadline) {
        if (current.status !== last) {
          send(current);
          last = current.status;
        }
        if (current.status === "DELIVERED" || current.status === "CANCELLED") break;
        await new Promise((r) => setTimeout(r, 2000));
        current = await trackOrder(ctx, params.id);
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive" },
  });
});
