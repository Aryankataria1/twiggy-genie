import { headers } from "next/headers";
import { redirect } from "next/navigation";
import AuthShell from "@/components/AuthShell";
import { checkAuthorizeRequest, publicOrigin, type AuthorizeParams } from "@/lib/oauth";
import { currentUser } from "@/lib/session";
import Consent from "./Consent";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connect an assistant · Twiggy Genie", robots: { index: false } };

/** Who gets the access, in words. The app's name is self-chosen, so this is the part to trust. */
function destination(redirectUri: string): string {
  const u = new URL(redirectUri);
  if (u.protocol === "https:") return u.hostname;
  if (u.protocol === "http:") return "an app on this computer";
  return `the “${u.protocol.slice(0, -1)}” app on this device`;
}

export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params: AuthorizeParams = {};
  for (const [k, v] of Object.entries(await searchParams)) params[k] = Array.isArray(v) ? v[0] : v;

  const req = await checkAuthorizeRequest(params, publicOrigin(await headers()));
  if (req.kind === "reject") redirect(req.redirectTo);
  if (req.kind === "fatal")
    return (
      <AuthShell title="This link didn't work" subtitle={req.message}>
        <p className="text-sm text-muted">Nothing was connected and nothing was shared.</p>
      </AuthShell>
    );

  const here = `/oauth/authorize?${new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => e[1] !== undefined))}`;
  const login = `/login?next=${encodeURIComponent(here)}`;
  const user = await currentUser();
  if (!user) redirect(login);

  return (
    <AuthShell title={`Connect ${req.clientName}?`} subtitle="It will be able to order food from Twiggy for you.">
      <Consent params={params} email={user.email} destination={destination(req.redirectUri)} switchHref={login} />
    </AuthShell>
  );
}
