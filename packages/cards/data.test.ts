import { expect, test } from "vitest";
import { cards, getCard, locations, patches, searchCards } from "./dist/index.js";

test("unique identifiers and traceable changes", () => {
  expect(new Set(cards.map((c) => c.cardDefId)).size).toBe(cards.length);
  expect(new Set(cards.map((c) => c.slug)).size).toBe(cards.length);
  for (const c of [...cards, ...locations])
    expect(patches.some((p) => p.patchId === c.lastChangedPatch)).toBe(true);
  for (const c of cards) expect(getCard(c.slug)).toBe(c);
  expect(searchCards("yondu", { cost: 1, owned: new Set(["Yondu"]) })).toHaveLength(1);
  expect(searchCards("yondu", { ability: "Activate" })).toHaveLength(0);
});
