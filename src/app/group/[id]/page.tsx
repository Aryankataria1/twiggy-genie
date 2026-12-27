import Link from "next/link";
import AppShell from "@/components/AppShell";
import GroupRoom from "@/components/group/GroupRoom";
import { Logo } from "@/components/ui/Food";
import { ThemeToggle } from "@/components/ui/Theme";
import { publicProfile } from "@/lib/commerce/users";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Group order · Twiggy Genie" };

/** The share link. Friends don't need an account; signed-in people (and the host) get the full app around it. */
export default async function GroupPage({ params }: PageProps<"/group/[id]">) {
  const { id } = await params;
  const user = await currentUser();
  if (user) {
    const profile = publicProfile(user);
    return (
      <AppShell profile={profile}>
        <GroupRoom id={id} defaultName={(profile.name || "").split(" ")[0]} />
      </AppShell>
    );
  }
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 md:px-6">
          <Link href="/" aria-label="Twiggy Genie home">
            <Logo />
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <Link href="/signup" className="btn">
              Join Twiggy
            </Link>
          </div>
        </div>
      </header>
      <GroupRoom id={id} />
    </div>
  );
}
