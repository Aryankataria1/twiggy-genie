import { oauthJson, preflight, protectedResourceMetadata, publicOrigin } from "@/lib/oauth";

export const dynamic = "force-dynamic";
export const GET = (req: Request) => oauthJson(protectedResourceMetadata(publicOrigin(req.headers, req.url)));
export const OPTIONS = preflight;
