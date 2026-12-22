import type { publicProfile } from "@/lib/commerce/users";
import type { viewCart } from "@/lib/commerce/cart";
import type { trackOrder } from "@/lib/commerce/orders";

export type Profile = ReturnType<typeof publicProfile>;
export type CartData = Awaited<ReturnType<typeof viewCart>>;
export type OrderData = Awaited<ReturnType<typeof trackOrder>>;
