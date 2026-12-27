/* eslint-disable @typescript-eslint/no-explicit-any -- loose payloads in assertions */
import { beforeAll, describe, expect, it } from "vitest";
import { getMenu } from "@/lib/commerce/catalog";
import { buildContext, type CommerceContext } from "@/lib/commerce/context";
import { addGroupItem, checkoutGroup, createGroup, groupView, removeGroupItem } from "@/lib/commerce/groups";
import { createUser } from "@/lib/commerce/users";
import { getDb } from "@/lib/db";
import { runTool } from "@/lib/tools/registry";

async function codeOf(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return "NO_ERROR";
}

let host: CommerceContext;
let other: CommerceContext;
let rid: string;
let safeDish: string;
let unsafeDish: string;
let dairyDish: string;

beforeAll(async () => {
  await getDb();
  host = buildContext(
    await createUser({ profile: { city: "Bengaluru", diet: "veg", allergens: ["peanut"], name: "Asha Rao", address: "12 Secret Lane" }, isEval: true }),
    "rest",
  );
  other = buildContext(await createUser({ profile: { city: "Bengaluru" }, isEval: true }), "rest");
  // Find an open restaurant with a dish safe for the host, one that isn't, and a safe one with dairy.
  for (const id of ["R001", "R002", "R003", "R004", "R005", "R006", "R008", "R009", "R010", "R011", "R012"]) {
    const m = await getMenu(host, id);
    if (!m.accepting_orders) continue;
    const safe = m.dishes.filter((d) => d.safe_for_you);
    const unsafe = m.dishes.find((d) => !d.safe_for_you);
    const dairy = safe.find((d) => d.allergens.includes("dairy"));
    const plain = safe.find((d) => !d.allergens.includes("dairy"));
    if (unsafe && dairy && plain) {
      rid = id;
      safeDish = plain.id;
      unsafeDish = unsafe.id;
      dairyDish = dairy.id;
      break;
    }
  }
  expect(rid).toBeTruthy();
});

describe("group orders", () => {
  it("friends add items with a link, and the view hides the host's private details", async () => {
    const { group_id } = await createGroup(host, rid);
    const v = await addGroupItem(group_id, { name: "Ravi", member_key: "ravi-key-123", dish_id: safeDish, quantity: 2 });
    expect(v.items).toHaveLength(1);
    expect(v.items[0]).toMatchObject({ member_name: "Ravi", dish_id: safeDish, quantity: 2, mine: true });
    expect(v.members[0].name).toBe("Ravi");
    expect(v.host_name).toBe("Asha");
    const raw = JSON.stringify(await groupView(group_id));
    expect(raw).not.toContain("Secret Lane");
    expect(raw).not.toContain("@");
    // The shared menu only lists dishes safe for the host.
    expect(v.menu.every((d: any) => d.safe_for_you)).toBe(true);
  });

  it("refuses a dish that breaks the host's diet or allergies", async () => {
    const { group_id } = await createGroup(host, rid);
    const code = await codeOf(addGroupItem(group_id, { name: "Ravi", member_key: "ravi-key-123", dish_id: unsafeDish }));
    expect(["DIET_VIOLATION", "ALLERGEN_VIOLATION"]).toContain(code);
  });

  it("also respects allergies the friend declares", async () => {
    const { group_id } = await createGroup(host, rid);
    const code = await codeOf(addGroupItem(group_id, { name: "Meera", member_key: "meera-key-1", dish_id: dairyDish, allergens: ["dairy"] }));
    expect(code).toBe("ALLERGEN_VIOLATION");
    await addGroupItem(group_id, { name: "Meera", member_key: "meera-key-1", dish_id: safeDish, allergens: ["dairy"] });
  });

  it("refuses dishes from another restaurant, bad names and closed restaurants", async () => {
    const { group_id } = await createGroup(host, rid);
    expect(await codeOf(addGroupItem(group_id, { name: "Ravi", member_key: "ravi-key-123", dish_id: "D2999" }))).toBe("DISH_NOT_FOUND");
    expect(await codeOf(addGroupItem(group_id, { name: "  ", member_key: "ravi-key-123", dish_id: safeDish }))).toBe("BAD_MEMBER");
    expect(await codeOf(createGroup(host, "R013"))).toBe("RESTAURANT_CLOSED");
    expect(await codeOf(groupView("nope-not-a-group"))).toBe("GROUP_NOT_FOUND");
  });

  it("only the author or the host can remove an item", async () => {
    const { group_id } = await createGroup(host, rid);
    const v = await addGroupItem(group_id, { name: "Ravi", member_key: "ravi-key-123", dish_id: safeDish });
    const itemId = v.items[0].id;
    expect(await codeOf(removeGroupItem(group_id, itemId, { memberKey: "someone-else-1" }))).toBe("NOT_GROUP_HOST");
    const after = await removeGroupItem(group_id, itemId, { userId: host.user.id });
    expect(after.items).toHaveLength(0);
  });

  it("host checkout fills the cart, then still needs the normal confirmation id", async () => {
    const { group_id } = await createGroup(host, rid);
    await addGroupItem(group_id, { name: "Ravi", member_key: "ravi-key-123", dish_id: safeDish, quantity: 2 });
    await addGroupItem(group_id, { name: "Meera", member_key: "meera-key-1", dish_id: safeDish });

    expect(await codeOf(checkoutGroup(other, group_id))).toBe("NOT_GROUP_HOST");
    const { cart } = await checkoutGroup(host, group_id);
    expect(cart.items).toEqual([expect.objectContaining({ dish_id: safeDish, quantity: 3 })]);

    const noId = await runTool(host, "place_order", {});
    expect(noId.ok).toBe(false);
    const preview: any = await runTool(host, "preview_order", {});
    expect(preview.ok).toBe(true);
    const placed: any = await runTool(host, "place_order", { confirmation_id: preview.data.confirmation_id });
    expect(placed.ok).toBe(true);

    // The group is closed once checked out.
    expect(await codeOf(addGroupItem(group_id, { name: "Late", member_key: "late-key-12", dish_id: safeDish }))).toBe("GROUP_CLOSED");
    expect((await groupView(group_id)).status).toBe("checked_out");
  });
});
