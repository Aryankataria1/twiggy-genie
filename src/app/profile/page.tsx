import { redirect } from "next/navigation";
import { publicProfile } from "@/lib/commerce/users";
import { currentUser } from "@/lib/session";
import ProfileEditor from "./ProfileEditor";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <ProfileEditor profile={publicProfile(user)} />;
}
