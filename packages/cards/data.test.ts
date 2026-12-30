import { expect, test } from "vitest";
import {
  canonicalCardId,
  cards,
  getCard,
  isCollectibleCardId,
  isKnownCardId,
  locations,
  patches,
  searchCards,
} from "./dist/index.js";

test("unique identifiers and traceable changes", () => {
  expect(new Set(cards.map((c) => c.cardDefId)).size).toBe(cards.length);
  expect(new Set(cards.map((c) => c.slug)).size).toBe(cards.length);
  for (const c of [...cards, ...locations])
    expect(patches.some((p) => p.patchId === c.lastChangedPatch)).toBe(true);
  for (const c of cards) expect(getCard(c.slug)).toBe(c);
  expect(searchCards("yondu", { cost: 1, owned: new Set(["Yondu"]) })).toHaveLength(1);
  expect(searchCards("yondu", { ability: "Activate" })).toHaveLength(0);
});

test("aliases preserve legacy ownership, search and stable slugs without treating slugs as IDs", () => {
  const old = "MisterSinister";
  const id = "MrSinister";
  expect(canonicalCardId(old)).toBe(id);
  expect(isCollectibleCardId(old)).toBe(true);
  expect(getCard(old)).toBe(getCard(id));
  expect(getCard("mister-sinister")).toBe(getCard(id));
  expect(isKnownCardId("mister-sinister")).toBe(false);
  expect(searchCards("mistersinister", { owned: new Set([old]) })).toEqual([getCard(id)]);
  for (const key of ["NewCard", "constructor", "__proto__", "toString"]) {
    expect(canonicalCardId(key)).toBe(key);
    expect(isKnownCardId(key)).toBe(false);
    expect(isCollectibleCardId(key)).toBe(false);
  }
});
