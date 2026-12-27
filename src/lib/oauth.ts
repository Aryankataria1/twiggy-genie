/**
 * A small OAuth 2.1 authorization server, so any assistant can connect with just the /mcp link:
 * discovery → the app registers itself → the user signs in and taps Allow → code + PKCE → tokens.
 *
 * - Public clients only (PKCE S256 is the proof), so there are no client secrets to store.
 * - Every secret (code, access token, refresh token) is random and stored only as a hash.
 * - A grant is one user's "Allow" for one app. Deleting it cuts that app off at once.
 */
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNotNull, isNull, lt, max, or } from "drizzle-orm";
import { z } from "zod";
import { issueToken, sha256 } from "./auth";
import { getDb } from "./db";
import { authTokens, oauthClients, oauthGrants } from "./db/schema";

export const SCOPE = "twiggy";
const CODE_TTL_MS = 5 * 60_000;
const ACCESS_TTL_SECONDS = 3600;
const GRANT_TTL_MS = 90 * 86_400_000;
/** A retried refresh inside this window is a flaky network, not a stolen token. */
const REUSE_GRACE_MS = 60_000;

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, authorization, mcp-protocol-version",
};

/** JSON for browser-based clients too. These endpoints never read cookies, so open CORS is safe. */
export function oauthJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS } });
}
export const preflight = () => new Response(null, { status: 204, headers: CORS });

export class OAuthError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
  toResponse() {
    return oauthJson({ error: this.code, error_description: this.message }, this.status);
  }
}

/** The origin the browser or assistant used, e.g. https://twiggy-genie-dun.vercel.app */
export function publicOrigin(headers: Headers, fallbackUrl?: string): string {
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!host) return new URL(fallbackUrl ?? "http://localhost").origin;
  const proto = headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? (/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

export const protectedResourceMetadata = (origin: string) => ({
  resource: `${origin}/mcp`,
  authorization_servers: [origin],
  scopes_supported: [SCOPE],
  bearer_methods_supported: ["header"],
  resource_name: "Twiggy",
});

export const authServerMetadata = (origin: string) => ({
  issuer: origin,
  authorization_endpoint: `${origin}/oauth/authorize`,
  token_endpoint: `${origin}/oauth/token`,
  registration_endpoint: `${origin}/oauth/register`,
  scopes_supported: [SCOPE, "offline_access"],
  response_types_supported: ["code"],
  response_modes_supported: ["query"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  token_endpoint_auth_methods_supported: ["none"],
  code_challenge_methods_supported: ["S256"],
  authorization_response_iss_parameter_supported: true,
});

/* ------------------------------------------------------------------ clients */

const isLoopback = (u: URL) => u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
/** Schemes that run code or read local content instead of opening an app. */
const UNSAFE_SCHEMES = new Set(["javascript:", "data:", "vbscript:", "file:", "blob:", "about:", "filesystem:", "view-source:", "ws:", "wss:", "ftp:"]);

/** https, http on this computer, or a desktop app's own scheme (cursor://…). */
export function isSafeRedirect(uri: string): boolean {
  if (uri.length > 2000 || !URL.canParse(uri)) return false;
  const u = new URL(uri);
  if (u.hash || u.username || u.password) return false;
  if (u.protocol === "https:" || isLoopback(u)) return true;
  if (u.protocol === "http:") return false;
  return !UNSAFE_SCHEMES.has(u.protocol) && /^[a-z][a-z0-9+.-]*:\/\//i.test(uri);
}

/** Exact match, except that a loopback address may use any port (RFC 8252 §7.3). */
export function redirectAllowed(registered: string[], uri: string): boolean {
  if (!isSafeRedirect(uri)) return false;
  if (registered.includes(uri)) return true;
  const u = new URL(uri);
  if (!isLoopback(u)) return false;
  return registered.some((r) => {
    const x = new URL(r);
    return isLoopback(x) && x.hostname === u.hostname && x.pathname === u.pathname && x.search === u.search;
  });
}

const Registration = z.object({
  redirect_uris: z.array(z.string()).min(1).max(20),
  client_name: z.string().optional(),
});

/** App names come from strangers: strip control and direction-changing characters, and keep them short. */
const cleanName = (s: string | undefined) => (s ?? "").replace(/[\p{C}]/gu, "").trim().slice(0, 60) || "An assistant";

export async function registerClient(body: unknown) {
  const parsed = Registration.safeParse(body);
  if (!parsed.success) throw new OAuthError("invalid_client_metadata", "redirect_uris is required");
  const { redirect_uris, client_name } = parsed.data;
  if (!redirect_uris.every(isSafeRedirect)) throw new OAuthError("invalid_redirect_uri", "Use https, a localhost address, or your app's own scheme");
  const id = `twc_${randomBytes(16).toString("base64url")}`;
  const name = cleanName(client_name);
  const db = await getDb();
  await db.insert(oauthClients).values({ id, name, redirectUris: redirect_uris });
  return {
    client_id: id,
    client_id_issued_at: Math.floor(Date.now() / 1000),
    client_name: name,
    redirect_uris,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    scope: SCOPE,
  };
}

/* ------------------------------------------------------------ authorization */

export type AuthorizeParams = Record<string, string | undefined>;

export type AuthorizeRequest =
  /** We can't trust where to send the user back to, so show the error here. */
  | { kind: "fatal"; message: string }
  /** The app is genuine but its request is wrong: tell the app. */
  | { kind: "reject"; redirectTo: string }
  | { kind: "ok"; clientId: string; clientName: string; redirectUri: string; codeChallenge: string; state?: string };

export function callbackUrl(redirectUri: string, origin: string, params: Record<string, string | undefined>): string {
  const u = new URL(redirectUri);
  for (const [k, v] of Object.entries({ ...params, iss: origin })) if (v !== undefined) u.searchParams.set(k, v);
  return u.toString();
}

/** Tokens only ever work on this server's /mcp, so a request for any other resource is refused. */
function resourceOk(resource: string | undefined | null, origin: string): boolean {
  if (!resource) return true;
  return [origin, `${origin}/mcp`].includes(resource.replace(/\/$/, ""));
}

export async function checkAuthorizeRequest(p: AuthorizeParams, origin: string): Promise<AuthorizeRequest> {
  const db = await getDb();
  const [client] = p.client_id ? await db.select().from(oauthClients).where(eq(oauthClients.id, p.client_id)).limit(1) : [];
  if (!client) return { kind: "fatal", message: "We don't recognise this app. Remove Twiggy from your assistant, then add it again." };
  if (!p.redirect_uri || !redirectAllowed(client.redirectUris, p.redirect_uri))
    return { kind: "fatal", message: "This app asked to send you somewhere it hasn't registered, so we stopped." };

  const reject = (error: string, error_description: string): AuthorizeRequest => ({
    kind: "reject",
    redirectTo: callbackUrl(p.redirect_uri!, origin, { error, error_description, state: p.state }),
  });
  if (p.response_type !== "code") return reject("unsupported_response_type", "Only response_type=code is supported");
  if (p.code_challenge_method !== "S256" || !/^[\w-]{43}$/.test(p.code_challenge ?? "")) return reject("invalid_request", "PKCE with S256 is required");
  if (!resourceOk(p.resource, origin)) return reject("invalid_target", "Unknown resource");
  return { kind: "ok", clientId: client.id, clientName: client.name, redirectUri: p.redirect_uri, codeChallenge: p.code_challenge!, state: p.state };
}

/** The user tapped Allow: records the grant and returns a one-time code. */
export async function createGrant(userId: string, r: Extract<AuthorizeRequest, { kind: "ok" }>): Promise<string> {
  const db = await getDb();
  const now = Date.now();
  // Sweep up grants whose code was never exchanged.
  await db.delete(oauthGrants).where(and(isNull(oauthGrants.codeUsedAt), lt(oauthGrants.codeExpiresAt, new Date(now))));
  const code = `twa_${randomBytes(32).toString("base64url")}`;
  await db.insert(oauthGrants).values({
    userId,
    clientId: r.clientId,
    redirectUri: r.redirectUri,
    codeChallenge: r.codeChallenge,
    codeHash: sha256(code),
    codeExpiresAt: new Date(now + CODE_TTL_MS),
    expiresAt: new Date(now + GRANT_TTL_MS),
  });
  return code;
}

/* ------------------------------------------------------------------- tokens */

const newRefreshToken = () => `twr_${randomBytes(32).toString("base64url")}`;

async function tokenResponse(grant: { id: string; userId: string }, refreshToken: string) {
  const access = await issueToken(grant.userId, "oauth", { ttlDays: ACCESS_TTL_SECONDS / 86_400, grantId: grant.id });
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL_SECONDS, refresh_token: refreshToken, scope: SCOPE };
}

async function exchangeCode(form: URLSearchParams, clientId: string) {
  const db = await getDb();
  const bad = new OAuthError("invalid_grant", "This sign-in code is invalid or has expired");
  const [grant] = await db.select().from(oauthGrants).where(eq(oauthGrants.codeHash, sha256(form.get("code") ?? ""))).limit(1);
  if (!grant || grant.clientId !== clientId || grant.redirectUri !== form.get("redirect_uri")) throw bad;
  const challenge = createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url");
  if (challenge !== grant.codeChallenge) throw bad;

  const now = new Date();
  const refresh = newRefreshToken();
  const [claimed] = await db
    .update(oauthGrants)
    .set({ codeUsedAt: now, refreshHash: sha256(refresh), refreshedAt: now })
    .where(and(eq(oauthGrants.id, grant.id), isNull(oauthGrants.codeUsedAt), gt(oauthGrants.codeExpiresAt, now)))
    .returning();
  if (!claimed) {
    // A code used twice may have been stolen: cut off whatever the first use got.
    await db.delete(oauthGrants).where(and(eq(oauthGrants.id, grant.id), isNotNull(oauthGrants.codeUsedAt)));
    throw bad;
  }
  return tokenResponse(claimed, refresh);
}

async function refreshGrant(form: URLSearchParams, clientId: string) {
  const db = await getDb();
  const old = sha256(form.get("refresh_token") ?? "");
  const now = new Date();
  const refresh = newRefreshToken();
  const [grant] = await db
    .update(oauthGrants)
    .set({ refreshHash: sha256(refresh), previousRefreshHash: old, refreshedAt: now, expiresAt: new Date(now.getTime() + GRANT_TTL_MS) })
    .where(and(eq(oauthGrants.refreshHash, old), eq(oauthGrants.clientId, clientId), gt(oauthGrants.expiresAt, now)))
    .returning();
  if (!grant) {
    await db
      .delete(oauthGrants)
      .where(and(eq(oauthGrants.previousRefreshHash, old), eq(oauthGrants.clientId, clientId), lt(oauthGrants.refreshedAt, new Date(now.getTime() - REUSE_GRACE_MS))));
    throw new OAuthError("invalid_grant", "Please connect Twiggy again");
  }
  await db.delete(authTokens).where(and(eq(authTokens.grantId, grant.id), lt(authTokens.expiresAt, now)));
  return tokenResponse(grant, refresh);
}

export async function handleTokenRequest(form: URLSearchParams, origin: string) {
  const clientId = form.get("client_id");
  if (!clientId) throw new OAuthError("invalid_client", "client_id is required", 401);
  if (!resourceOk(form.get("resource"), origin)) throw new OAuthError("invalid_target", "Unknown resource");
  switch (form.get("grant_type")) {
    case "authorization_code":
      return exchangeCode(form, clientId);
    case "refresh_token":
      return refreshGrant(form, clientId);
    default:
      throw new OAuthError("unsupported_grant_type", "Use authorization_code or refresh_token");
  }
}

/* -------------------------------------------------------- connected assistants */

export type Connection = { id: string; name: string; connectedAt: string; lastUsedAt: string | null };

export async function listConnections(userId: string): Promise<Connection[]> {
  const db = await getDb();
  const now = new Date();
  const [grants, keys] = await Promise.all([
    db
      .select({ id: oauthGrants.id, name: oauthClients.name, createdAt: oauthGrants.createdAt, used: max(authTokens.lastUsedAt) })
      .from(oauthGrants)
      .innerJoin(oauthClients, eq(oauthClients.id, oauthGrants.clientId))
      .leftJoin(authTokens, eq(authTokens.grantId, oauthGrants.id))
      .where(and(eq(oauthGrants.userId, userId), isNotNull(oauthGrants.codeUsedAt), gt(oauthGrants.expiresAt, now)))
      .groupBy(oauthGrants.id, oauthClients.name)
      .orderBy(desc(oauthGrants.createdAt)),
    db
      .select()
      .from(authTokens)
      .where(and(eq(authTokens.userId, userId), eq(authTokens.kind, "mcp"), or(isNull(authTokens.expiresAt), gt(authTokens.expiresAt, now))))
      .orderBy(desc(authTokens.createdAt)),
  ]);
  return [
    ...grants.map((g) => ({ id: g.id, name: g.name, connectedAt: g.createdAt.toISOString(), lastUsedAt: g.used?.toISOString() ?? null })),
    ...keys.map((k) => ({ id: k.id, name: "Connection key", connectedAt: k.createdAt.toISOString(), lastUsedAt: k.lastUsedAt?.toISOString() ?? null })),
  ];
}

export async function disconnect(userId: string, id: string): Promise<boolean> {
  if (!z.uuid().safeParse(id).success) return false;
  const db = await getDb();
  const a = await db.delete(oauthGrants).where(and(eq(oauthGrants.id, id), eq(oauthGrants.userId, userId))).returning({ id: oauthGrants.id });
  if (a.length) return true;
  const b = await db
    .delete(authTokens)
    .where(and(eq(authTokens.id, id), eq(authTokens.userId, userId), eq(authTokens.kind, "mcp")))
    .returning({ id: authTokens.id });
  return b.length > 0;
}
