import Link from "next/link";
import { allCredits, sized } from "@/lib/food-images";
import { Logo } from "@/components/ui/Food";

export const metadata = { title: "Photo credits · Twiggy Genie" };

/** Attribution for the freely licensed Wikimedia Commons photos used across the app. */
export default function CreditsPage() {
  const credits = allCredits();
  return (
    <div className="mx-auto max-w-5xl px-5 py-10">
      <Link href="/">
        <Logo />
      </Link>
      <h1 className="mt-8 font-display text-4xl font-extrabold">Food photo credits</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Dish photos come from Wikimedia Commons and are used under their free licences. Each one links to its source page with full author and licence details. Photos
        illustrate the dish type, not a specific restaurant&apos;s food.
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {credits.map((c) => (
          <li key={c.page} className="card overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sized(c.src, 400)} alt={c.dishes.join(", ")} loading="lazy" className="aspect-[4/3] w-full object-cover" />
            <div className="space-y-1 p-4 text-xs">
              <div className="text-sm font-semibold">{c.dishes.join(", ")}</div>
              <div className="text-muted">
                By {c.artist} ·{" "}
                {c.licenseUrl ? (
                  <a href={c.licenseUrl} className="underline" target="_blank" rel="noreferrer">
                    {c.license}
                  </a>
                ) : (
                  c.license
                )}
              </div>
              <a href={c.page} target="_blank" rel="noreferrer" className="text-brand-ink underline">
                Source on Wikimedia Commons ↗
              </a>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
