import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import ConnectPanel from "./ConnectPanel";

export const dynamic = "force-dynamic";

export default async function ConnectPage() {
  if (!(await currentUser())) redirect("/login");
  return <ConnectPanel />;
}
