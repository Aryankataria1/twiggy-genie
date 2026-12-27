import { headers } from "next/headers";
import AppShell from "@/components/AppShell";
import { publicOrigin } from "@/lib/oauth";
import { requireProfile } from "@/lib/page-user";
import ConnectPanel from "./ConnectPanel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connect an assistant · Twiggy Genie" };

export default async function ConnectPage() {
  const profile = await requireProfile();
  return (
    <AppShell profile={profile}>
      <ConnectPanel url={`${publicOrigin(await headers())}/mcp`} />
    </AppShell>
  );
}
