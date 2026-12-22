import AppShell from "@/components/AppShell";
import Explore from "@/components/food/Explore";
import { requireProfile } from "@/lib/page-user";

export const dynamic = "force-dynamic";
export const metadata = { title: "Explore · Twiggy Genie" };

export default async function ExplorePage() {
  const profile = await requireProfile();
  return (
    <AppShell profile={profile}>
      <Explore profile={profile} />
    </AppShell>
  );
}
