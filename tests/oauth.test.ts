import { createHash } from "node:crypto";
import { auth, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { OAuthClientInformationMixed, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { GET as asMeta } from "@/app/.well-known/oauth-authorization-server/[[...path]]/route";
import { GET as prMeta } from "@/app/.well-known/oauth-protected-resource/[[...path]]/route";
import { DELETE as disconnectRoute } from "@/app/api/connections/[id]/route";
import { GET as connectionsRoute } from "@/app/api/connections/route";
import { POST as decide } from "@/app/api/oauth/decision/route";
import { POST as tokensRoute } from "@/app/api/tokens/route";
import { GET as mcpGet, POST as mcpPost } from "@/app/mcp/route";
import { POST as register } from "@/app/oauth/register/route";
import { POST as token } from "@/app/oauth/token/route";
import { issueToken, sha256 } from "@/lib/auth";
import { createUser } from "@/lib/commerce/users";
import { getDb } from "@/lib/db";
import { oauthGrants } from "@/lib/db/schema";
import { safeNext } from "@/lib/next-path";
import { isSafeRedirect, redirectAllowed } from "@/lib/oauth";

const ORIGIN = "https://twiggy.test";
const CALLBACK = "https://assistant.test/callback";

const route: typeof fetch = async (input, init) => {
  const req = new Request(input as string | URL | Request, init);
  const path = new URL(req.url).pathname;
  if (path.startsWith("/.well-known/oauth-protected-resource")) return prMeta(req);
  if (path.startsWith("/.well-known/oauth-authorization-server")) return asMeta(req);
  if (path === "/oauth/register") return register(req);
  if (path === "/oauth/token") return token(req);
  if (path === "/mcp") return req.method === "POST" ? mcpPost(req) : mcpGet(req);
  return new Response(null, { status: 404 });
};

async function newSession() {
  const user = await createUser({ profile: { city: "Bengaluru" }, isEval: true });
  return { user, session: await issueToken(user.id, "session") };
}

function decision(session: string, params: Record<string, string>, allow = true, origin = ORIGIN) {
  return decide(
    new Request(`${ORIGIN}/api/oauth/decision`, {
      method: "POST",
      headers: { "content-type": "application/json", origin, cookie: `twiggy_session=${session}` },
      body: JSON.stringify({ params, allow }),
    }),
  );
}
const post = (body: Record<string, string>) => token(new Request(`${ORIGIN}/oauth/token`, { method: "POST", body: new URLSearchParams(body) }));
const callMcp = (bearer: string) =>
  mcpPost(
    new Request(`${ORIGIN}/mcp`, {
      method: "POST",
      headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    }),
  );

const VERIFIER = "v".repeat(64);
async function setup() {
  const s = await newSession();
  const reg = await register(new Request(`${ORIGIN}/oauth/register`, { method: "POST", body: JSON.stringify({ client_name: "Test AI", redirect_uris: [CALLBACK] }) }));
  expect(reg.status).toBe(201);
  const { client_id } = await reg.json();
  const params = {
    client_id,
    redirect_uri: CALLBACK,
    response_type: "code",
    code_challenge: createHash("sha256").update(VERIFIER).digest("base64url"),
    code_challenge_method: "S256",
    state: "xyz",
    resource: `${ORIGIN}/mcp`,
  };
  return { ...s, client_id, params };
}
async function connected() {
  const s = await setup();
  const { redirect } = await (await decision(s.session, s.params)).json();
  const code = new URL(redirect).searchParams.get("code")!;
  const exchange = { grant_type: "authorization_code", code, client_id: s.client_id, redirect_uri: CALLBACK, code_verifier: VERIFIER };
  const res = await post(exchange);
  expect(res.status).toBe(200);
  return { ...s, exchange, tokens: (await res.json()) as { access_token: string; refresh_token: string } };
}

describe("one-link sign-in", () => {
  it("connects the official MCP client from nothing but the /mcp link", async () => {
    const { session } = await newSession();
    let info: OAuthClientInformationMixed | undefined, tokens: OAuthTokens | undefined, verifier = "", authorizeUrl: URL | undefined;
    const provider: OAuthClientProvider = {
      redirectUrl: CALLBACK,
      clientMetadata: { client_name: "Test AI", redirect_uris: [CALLBACK] },
      clientInformation: () => info,
      saveClientInformation: (i) => void (info = i),
      tokens: () => tokens,
      saveTokens: (t) => void (tokens = t),
      redirectToAuthorization: (u) => void (authorizeUrl = u),
      saveCodeVerifier: (v) => void (verifier = v),
      codeVerifier: () => verifier,
    };
    const url = new URL(`${ORIGIN}/mcp`);
    await expect(new Client({ name: "t", version: "1" }).connect(new StreamableHTTPClientTransport(url, { authProvider: provider, fetch: route }))).rejects.toThrow();
    expect(authorizeUrl?.pathname).toBe("/oauth/authorize");

    const { redirect } = await (await decision(session, Object.fromEntries(authorizeUrl!.searchParams))).json();
    const back = new URL(redirect);
    expect(back.searchParams.get("iss")).toBe(ORIGIN);
    expect(await auth(provider, { serverUrl: url, authorizationCode: back.searchParams.get("code")!, fetchFn: route })).toBe("AUTHORIZED");

    const client = new Client({ name: "t", version: "1" });
    await client.connect(new StreamableHTTPClientTransport(url, { authProvider: provider, fetch: route }));
    expect((await client.listTools()).tools.map((t) => t.name)).toContain("place_order");
    await client.close();
  });

  it("returns state, and sends the app away when the user cancels", async () => {
    const s = await setup();
    const back = new URL((await (await decision(s.session, s.params, false)).json()).redirect);
    expect(back.searchParams.get("error")).toBe("access_denied");
    expect(back.searchParams.get("state")).toBe("xyz");
    expect(back.searchParams.has("code")).toBe(false);
  });

  it("needs the user's own web session, from our own page", async () => {
    const s = await connected();
    expect((await decision(s.session, s.params, true, "https://evil.test")).status).toBe(403);
    expect((await decision("nope", s.params)).status).toBe(401);
    expect((await decision(s.tokens.access_token, s.params)).status).toBe(401);
    expect((await decision(await issueToken(s.user.id, "mcp"), s.params)).status).toBe(401);
  });

  it("never sends a code to an unregistered address, and insists on PKCE", async () => {
    const s = await setup();
    expect((await decision(s.session, { ...s.params, redirect_uri: "https://evil.test/cb" })).status).toBe(400);
    expect((await decision(s.session, { ...s.params, client_id: "twc_nope" })).status).toBe(400);
    for (const bad of [{ code_challenge: "" }, { code_challenge_method: "plain" }, { resource: "https://other.test/mcp" }]) {
      const { redirect } = await (await decision(s.session, { ...s.params, ...bad })).json();
      expect(new URL(redirect).searchParams.has("error")).toBe(true);
      expect(new URL(redirect).searchParams.has("code")).toBe(false);
    }
  });

  it("rejects a wrong verifier, app or address, and expired codes", async () => {
    const s = await setup();
    const code = new URL((await (await decision(s.session, s.params)).json()).redirect).searchParams.get("code")!;
    const good = { grant_type: "authorization_code", code, client_id: s.client_id, redirect_uri: CALLBACK, code_verifier: VERIFIER };
    for (const bad of [{ code_verifier: "w".repeat(64) }, { client_id: "twc_other" }, { redirect_uri: "https://evil.test" }, { code: "nope" }]) {
      const r = await post({ ...good, ...bad });
      expect(r.status).toBe(400);
      expect((await r.json()).error).toBe("invalid_grant");
    }
    await (await getDb()).update(oauthGrants).set({ codeExpiresAt: new Date(0) }).where(eq(oauthGrants.codeHash, sha256(code)));
    expect((await post(good)).status).toBe(400);
  });

  it("using a code twice cuts the connection off", async () => {
    const s = await connected();
    expect((await callMcp(s.tokens.access_token)).status).toBe(200);
    expect((await post(s.exchange)).status).toBe(400);
    expect((await callMcp(s.tokens.access_token)).status).toBe(401);
  });

  it("rotates refresh tokens, forgives a quick retry, and revokes on later reuse", async () => {
    const s = await connected();
    const refresh = (refresh_token: string) => post({ grant_type: "refresh_token", refresh_token, client_id: s.client_id });
    const second = await (await refresh(s.tokens.refresh_token)).json();
    expect((await callMcp(second.access_token)).status).toBe(200);
    expect((await refresh(s.tokens.refresh_token)).status).toBe(400);
    expect((await callMcp(second.access_token)).status).toBe(200);

    await (await getDb()).update(oauthGrants).set({ refreshedAt: new Date(Date.now() - 120_000) }).where(eq(oauthGrants.refreshHash, sha256(second.refresh_token)));
    expect((await refresh(s.tokens.refresh_token)).status).toBe(400);
    expect((await callMcp(second.access_token)).status).toBe(401);
  });

  it("an assistant's token works on /mcp only", async () => {
    const s = await connected();
    const req = new Request(`${ORIGIN}/api/tokens`, { method: "POST", headers: { authorization: `Bearer ${s.tokens.access_token}` } });
    expect((await tokensRoute(req, { params: Promise.resolve({}) })).status).toBe(401);
  });

  it("lists connections and disconnects only your own", async () => {
    const s = await connected();
    const other = await newSession();
    const as = (session: string, method = "GET") => new Request(`${ORIGIN}/api/connections`, { method, headers: { cookie: `twiggy_session=${session}` } });
    const list = async (session: string) => (await (await connectionsRoute(as(session), { params: Promise.resolve({}) })).json()).connections;
    const [c] = await list(s.session);
    expect(c.name).toBe("Test AI");
    expect(await list(other.session)).toEqual([]);
    const params = { params: Promise.resolve({ id: c.id as string }) };
    expect((await disconnectRoute(as(other.session, "DELETE"), params)).status).toBe(404);
    expect((await callMcp(s.tokens.access_token)).status).toBe(200);
    expect((await disconnectRoute(as(s.session, "DELETE"), params)).status).toBe(200);
    expect((await callMcp(s.tokens.access_token)).status).toBe(401);
    expect(await list(s.session)).toEqual([]);
  });
});

describe("addresses", () => {
  it("accepts https, this computer and app schemes only", () => {
    for (const ok of ["https://claude.ai/api/mcp/auth_callback", "http://localhost:3118/callback", "http://127.0.0.1/cb", "cursor://anysphere.cursor-mcp/oauth/callback"]) expect(isSafeRedirect(ok), ok).toBe(true);
    for (const bad of ["http://evil.test/cb", "javascript:alert(1)", "javascript://x/%0aalert(1)", "data://text/html,x", "file:///etc/passwd", "https://a.test/#x", "https://user@evil.test/", "nonsense"]) expect(isSafeRedirect(bad), bad).toBe(false);
  });
  it("ignores the port on this computer, and nothing else", () => {
    expect(redirectAllowed(["http://localhost/callback"], "http://localhost:5123/callback")).toBe(true);
    expect(redirectAllowed(["http://localhost/callback"], "http://localhost:5123/other")).toBe(false);
    expect(redirectAllowed(["https://a.test/cb"], "https://a.test:8443/cb")).toBe(false);
  });
  it("only returns to pages on this site after login", () => {
    expect(safeNext("/oauth/authorize?a=1")).toBe("/oauth/authorize?a=1");
    for (const bad of [null, "", "https://evil.test", "//evil.test", "/\\evil.test", "/\t/evil.test", "javascript:alert(1)"]) expect(safeNext(bad), String(bad)).toBe("/");
  });
});
