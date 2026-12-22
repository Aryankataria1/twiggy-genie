import AppShell from "@/components/AppShell";
import RestaurantMenu from "@/components/food/RestaurantMenu";
import { requireProfile } from "@/lib/page-user";

export const dynamic = "force-dynamic";

export default async function RestaurantPage({ params }: PageProps<"/restaurants/[id]">) {
  const profile = await requireProfile();
  const { id } = await params;
  return (
    <AppShell profile={profile}>
      <RestaurantMenu id={id} />
    </AppShell>
  );
}
