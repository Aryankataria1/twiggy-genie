import { redirect } from "next/navigation";
import { hasLlmKey } from "@/lib/agent/genie";
import { publicProfile } from "@/lib/commerce/users";
import { currentUser } from "@/lib/session";
import GenieApp from "@/components/GenieApp";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <GenieApp profile={publicProfile(user)} llmReady={hasLlmKey()} />;
}
