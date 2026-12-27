/** Where to go after logging in. Only paths on this site, so a link can't bounce people elsewhere. */
export function safeNext(raw: string | null | undefined): string {
  if (!raw?.startsWith("/") || !URL.canParse(raw, "http://twiggy.invalid")) return "/";
  const u = new URL(raw, "http://twiggy.invalid");
  return u.origin === "http://twiggy.invalid" ? u.pathname + u.search : "/";
}
