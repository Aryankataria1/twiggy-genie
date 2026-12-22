import AppShell from "@/components/AppShell";
import Orders from "@/components/orders/Orders";
import { requireProfile } from "@/lib/page-user";

export const dynamic = "force-dynamic";
export const metadata = { title: "Orders · Twiggy Genie" };

export default async function OrdersPage({ searchParams }: PageProps<"/orders">) {
  const profile = await requireProfile();
  const { highlight } = await searchParams;
  return (
    <AppShell profile={profile}>
      <Orders highlight={typeof highlight === "string" ? highlight : undefined} />
    </AppShell>
  );
}
