import { authenticate } from "./auth";
import { buildContext, type CommerceContext } from "./commerce/context";
import { CommerceError } from "./commerce/errors";
import { ProfileError } from "./commerce/users";
import type { User } from "./db/schema";

export function json(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
  });
}

export function errorResponse(e: unknown): Response {
  if (e instanceof CommerceError) {
    const status = e.code.endsWith("NOT_FOUND") ? 404 : 409;
    return json(e.toJSON(), { status });
  }
  if (e instanceof ProfileError) return json({ ok: false, error: { code: "BAD_PROFILE", message: e.message } }, { status: 400 });
  console.error(e);
  return json({ ok: false, error: { code: "INTERNAL", message: "Internal error" } }, { status: 500 });
}

/** Wraps a route handler that needs a signed-in user (cookie or bearer). */
export function withUser<P = unknown>(
  fn: (req: Request, user: User, ctx: CommerceContext, params: P) => Promise<Response>,
) {
  return async (req: Request, route: { params: Promise<P> }): Promise<Response> => {
    try {
      const user = await authenticate(req);
      if (!user) return json({ ok: false, error: { code: "UNAUTHENTICATED", message: "Sign in or send a bearer token." } }, { status: 401 });
      return await fn(req, user, buildContext(user, "rest"), (await route?.params) as P);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export async function readJson<T = unknown>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}
