"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";

type Props = { to: "/login" | "/signup"; children: ReactNode };
const cls = "font-semibold text-brand-ink underline";

function WithNext({ to, children }: Props) {
  const next = useSearchParams().get("next");
  return (
    <Link href={next ? `${to}?next=${encodeURIComponent(next)}` : to} className={cls}>
      {children}
    </Link>
  );
}

/** Log in ↔ Sign up link that remembers where the user was heading (e.g. approving an assistant). */
export default function AuthLink(p: Props) {
  return (
    <Suspense fallback={<Link href={p.to} className={cls}>{p.children}</Link>}>
      <WithNext {...p} />
    </Suspense>
  );
}
