import { redirect } from "next/navigation";
import { publicProfile } from "./commerce/users";
import { currentUser } from "./session";

/** For signed-in pages: the user's public profile, or a redirect to /login. */
export async function requireProfile() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return publicProfile(user);
}
