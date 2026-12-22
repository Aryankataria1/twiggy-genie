import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { getDb } from "./db";
import { authTokens, users, type User } from "./db/schema";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, keylen: number) => Promise<Buffer>;

export const SESSION_COOKIE = "twiggy_session";
const SESSION_TTL_DAYS = 30;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [algo, saltHex, keyHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !keyHex) return false;
  const key = await scrypt(password, Buffer.from(saltHex, "hex"), 64);
  const expected = Buffer.from(keyHex, "hex");
  return key.length === expected.length && timingSafeEqual(key, expected);
}

function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

export type TokenKind = "session" | "mcp" | "eval";

/** Issues an opaque random token. Only its hash is stored. */
export async function issueToken(
  userId: string,
  kind: TokenKind,
  opts: { label?: string; ttlDays?: number | null } = {},
): Promise<string> {
  const db = await getDb();
  const prefix = kind === "session" ? "tws" : kind === "eval" ? "twe" : "twm";
  const token = `${prefix}_${randomBytes(24).toString("base64url")}`;
  const ttl = opts.ttlDays === undefined ? (kind === "session" ? SESSION_TTL_DAYS : null) : opts.ttlDays;
  await db.insert(authTokens).values({
    userId,
    tokenHash: sha256(token),
    kind,
    label: opts.label ?? null,
    expiresAt: ttl ? new Date(Date.now() + ttl * 86_400_000) : null,
  });
  return token;
}

export async function userFromToken(token: string | null | undefined): Promise<User | null> {
  if (!token) return null;
  const db = await getDb();
  const now = new Date();
  const rows = await db
    .select({ user: users, tokenId: authTokens.id })
    .from(authTokens)
    .innerJoin(users, eq(users.id, authTokens.userId))
    .where(
      and(
        eq(authTokens.tokenHash, sha256(token)),
        or(isNull(authTokens.expiresAt), gt(authTokens.expiresAt, now)),
      ),
    )
    .limit(1);
  if (!rows[0]) return null;
  // Best effort; never block a request on bookkeeping.
  db.update(authTokens).set({ lastUsedAt: now }).where(eq(authTokens.id, rows[0].tokenId)).catch(() => {});
  return rows[0].user;
}

export async function revokeToken(token: string): Promise<void> {
  const db = await getDb();
  await db.delete(authTokens).where(eq(authTokens.tokenHash, sha256(token)));
}

export function bearerFrom(req: Request): string | null {
  const h = req.headers.get("authorization");
  if (!h) return null;
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m ? m[1].trim() : null;
}

function cookieFrom(req: Request, name: string): string | null {
  const raw = req.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

/** Bearer token (MCP clients, scripts) or the web session cookie. */
export async function authenticate(req: Request): Promise<User | null> {
  return userFromToken(bearerFrom(req) ?? cookieFrom(req, SESSION_COOKIE));
}

export function sessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${
    SESSION_TTL_DAYS * 86400
  }${secure}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function sessionTokenFrom(req: Request): string | null {
  return cookieFrom(req, SESSION_COOKIE);
}
