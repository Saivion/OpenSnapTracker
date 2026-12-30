import { readFileSync } from "node:fs";
import { cards } from "@opensnaptracker/cards";
import { expect, test, vi } from "vitest";
import { clipboard, decodeDeck, encodeDeck } from "./dist/index.js";

const ids = cards.slice(0, 12).map((c) => c.cardDefId);
test("JSON and compact blocks", () => {
  for (const format of ["json", "compact"] as const) {
    const block = clipboard(ids, format);
    const out = decodeDeck(`# title\r\nanything\n${block}\n`);
    expect(out).toMatchObject({ valid: true, cards: ids, warnings: [], format });
    expect(block).toContain(encodeDeck(ids, format));
  }
  expect(decodeDeck(clipboard(ids)).cards).toEqual(ids);
});
test("unrecognized IDs survive", () => {
  const deck = ["NextCard", ...ids.slice(1)];
  const raw = encodeDeck(deck);
  expect(decodeDeck(clipboard(deck))).toMatchObject({
    valid: true,
    cards: deck,
    unknownCardDefIds: ["NextCard"],
  });
  expect(decodeDeck(raw).warnings).toHaveLength(1);
});
test("live compact fixture survives a round trip", () => {
  const code = readFileSync("fixtures/export.txt", "utf8").trim();
  const out = decodeDeck(code);
  expect(out.valid).toBe(true);
  expect(encodeDeck(out.cards, out.format)).toBe(code);
});
test("bounds, comments, bad bytes, schema and duplicates", () => {
  for (const code of [
    "# test",
    "a".repeat(66000),
    "%%",
    "//8=",
    btoa("{}"),
    btoa("a,b,c"),
    btoa('{"Cards":[]}'),
  ])
    expect(decodeDeck(code).valid).toBe(false);
  expect(() => encodeDeck(ids.slice(1))).toThrow();
  const duplicate = ids.map(() => ids[0]);
  expect(() => encodeDeck(duplicate)).toThrow();
  expect(
    decodeDeck(btoa(JSON.stringify({ Cards: duplicate.map((CardDefId) => ({ CardDefId })) }))).valid,
  ).toBe(false);
});

test("legacy JSON and compact aliases normalize before duplicate checks and exports", () => {
  const others = ids.filter((id) => id !== "MrSinister").slice(0, 11);
  const old = ["MisterSinister", ...others];
  const canonical = ["MrSinister", ...others];
  const legacyJSON = btoa(JSON.stringify({ Cards: old.map((CardDefId) => ({ CardDefId })) }));
  expect(decodeDeck(legacyJSON).cards).toEqual(canonical);
  expect(encodeDeck(old)).toBe(encodeDeck(canonical));
  expect(clipboard(old)).toContain("Mister Sinister");
  const legacyCompact = btoa(atob(encodeDeck(canonical, "compact")).replace("MrSnstrA", "MstrSnstrE"));
  expect(decodeDeck(legacyCompact).cards).toEqual(canonical);
  const duplicate = ["MisterSinister", "MrSinister", ...others.slice(1)];
  expect(() => encodeDeck(duplicate)).toThrow("Duplicate card");
  expect(
    decodeDeck(btoa(JSON.stringify({ Cards: duplicate.map((CardDefId) => ({ CardDefId })) }))).valid,
  ).toBe(false);
});

test("compact collisions do not silently substitute a different card", async () => {
  vi.resetModules();
  vi.doMock("@opensnaptracker/cards", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@opensnaptracker/cards")>()),
    cards: [...cards, { cardDefId: "Rata" }, { cardDefId: "Roto" }],
  }));
  try {
    const codec = await import("./dist/index.js");
    const code = btoa(["Rt4", ...Array.from({ length: 11 }, (_, i) => `Z${i}`)].join(","));
    expect(codec.decodeDeck(code).unknownCardDefIds).toContain("Rt4");
    expect(() => codec.encodeDeck(["Rata", ...ids.slice(1)], "compact")).toThrow("Ambiguous compact");
    expect(codec.decodeDeck(codec.encodeDeck(["Roto", ...ids.slice(1)])).cards[0]).toBe("Roto");
  } finally {
    vi.doUnmock("@opensnaptracker/cards");
    vi.resetModules();
  }
});
