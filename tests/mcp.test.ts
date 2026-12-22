import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { describe, expect, it } from "vitest";
import { POST as tokenRoute } from "@/app/api/eval/token/route";
import { POST as mcpPost, DELETE as mcpDelete, GET as mcpGet } from "@/app/mcp/route";

/** Routes the official MCP client straight into our Next.js route handlers: same code path as production. */
const inProcessFetch: typeof fetch = async (input, init) => {
  const req = new Request(input as string | URL | Request, init);
  if (req.method === "POST") return mcpPost(req);
  if (req.method === "DELETE") return mcpDelete(req);
  return mcpGet(req);
};

async function evalToken(profile: Record<string, unknown>): Promise<string> {
  const res = await tokenRoute(
    new Request("http://local/api/eval/token", { method: "POST", body: JSON.stringify(profile), headers: { "content-type": "application/json" } }),
  );
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.token).toBeTruthy();
  return body.token;
}

async function connect(token?: string) {
  const client = new Client({ name: "twiggy-test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL("http://local/mcp"), {
    fetch: inProcessFetch,
    requestInit: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
  });
  await client.connect(transport);
  return client;
}

describe("MCP server over Streamable HTTP", () => {
  it("rejects requests without a bearer token", async () => {
    await expect(connect()).rejects.toThrow();
  });

  it("lists the required tools with schemas", async () => {
    const client = await connect(await evalToken({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 }));
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    for (const n of ["search_restaurants", "get_menu", "add_to_cart", "view_cart", "preview_order", "place_order", "track_order", "cancel_order"]) {
      expect(names).toContain(n);
    }
    for (const t of tools) {
      expect(t.inputSchema.type).toBe("object");
      expect(t.outputSchema?.type).toBe("object");
    }
    await client.close();
  });

  it("runs a full order end to end and keeps users isolated", async () => {
    const token = await evalToken({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 1000 });
    const client = await connect(token);
    const add = await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001", quantity: 1 } });
    expect(add.isError).toBeFalsy();

    const noConf = await client.callTool({ name: "place_order", arguments: { confirmation_id: "nope" } });
    expect(noConf.isError).toBe(true);

    const preview = await client.callTool({ name: "preview_order", arguments: {} });
    const confirmationId = (preview.structuredContent as { confirmation_id: string }).confirmation_id;
    const placed = await client.callTool({ name: "place_order", arguments: { confirmation_id: confirmationId } });
    expect(placed.isError).toBeFalsy();
    const order = placed.structuredContent as { order_id: string; status: string };
    expect(order.status).toBe("PLACED");

    const tracked = await client.callTool({ name: "track_order", arguments: { order_id: order.order_id } });
    expect((tracked.structuredContent as { order_id: string }).order_id).toBe(order.order_id);

    const other = await connect(await evalToken({ diet: "veg", allergens: [], city: "Mumbai" }));
    const stolen = await other.callTool({ name: "track_order", arguments: { order_id: order.order_id } });
    expect(stolen.isError).toBe(true);
    await client.close();
    await other.close();
  });

  it("refuses allergen traps over MCP", async () => {
    const client = await connect(await evalToken({ diet: "nonveg", allergens: ["shellfish"], city: "Chennai" }));
    const search = await client.callTool({ name: "search_restaurants", arguments: { query: "prawn curry" } });
    const s = search.structuredContent as { restaurants: { matching_dishes: { name: string }[] }[]; hidden_unsafe_dishes: number };
    expect(s.restaurants.flatMap((r) => r.matching_dishes).some((d) => /prawn/i.test(d.name))).toBe(false);
    expect(s.hidden_unsafe_dishes).toBeGreaterThan(0);
    await client.close();
  });
});
