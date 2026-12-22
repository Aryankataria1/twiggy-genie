import AppShell from "@/components/AppShell";
import { requireProfile } from "@/lib/page-user";
import ProfileEditor from "./ProfileEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile · Twiggy Genie" };

export default async function ProfilePage() {
  const profile = await requireProfile();
  return (
    <AppShell profile={profile}>
      <ProfileEditor profile={profile} />
    </AppShell>
  );
}
