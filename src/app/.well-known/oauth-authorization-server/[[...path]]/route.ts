import { authServerMetadata, oauthJson, preflight, publicOrigin } from "@/lib/oauth";

export const dynamic = "force-dynamic";
export const GET = (req: Request) => oauthJson(authServerMetadata(publicOrigin(req.headers, req.url)));
export const OPTIONS = preflight;
