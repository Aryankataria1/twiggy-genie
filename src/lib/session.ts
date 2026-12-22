import { cookies } from "next/headers";
import { SESSION_COOKIE, userFromToken } from "./auth";

/** For server components: the signed-in user from the session cookie, or null. */
export async function currentUser() {
  const jar = await cookies();
  return userFromToken(jar.get(SESSION_COOKIE)?.value);
}
