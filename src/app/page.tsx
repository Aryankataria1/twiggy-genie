import { hasLlmKey } from "@/lib/agent/genie";
import { publicProfile } from "@/lib/commerce/users";
import { currentUser } from "@/lib/session";
import AppShell from "@/components/AppShell";
import GenieApp from "@/components/GenieApp";
import Landing from "@/components/landing/Landing";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await currentUser();
  if (!user) return <Landing />;
  const profile = publicProfile(user);
  return (
    <AppShell profile={profile} bare>
      <GenieApp profile={profile} llmReady={hasLlmKey()} />
    </AppShell>
  );
}
