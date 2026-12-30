import { expect, test } from "vitest";
import {
  artists,
  buildCatalogMetadata,
  cards,
  history,
  locations,
  patches,
  series,
  variants,
} from "./dist/index.js";

test("the published series and credits refer to actual cards and variants", () => {
  expect(series.flatMap((s) => s.cardDefIds).sort()).toEqual(
    cards
      .filter((c) => c.status === "released" && c.collectible && c.series !== null)
      .map((c) => c.cardDefId)
      .sort(),
  );
  expect(artists.find((a) => a.slug === "dan-hipp")?.cardDefIds).toEqual(
    expect.arrayContaining(["CaptainAmerica", "Dazzler"]),
  );
  for (const artist of artists) {
    for (const variantId of artist.variantIds) {
      const v = variants.find((item) => item.variantId === variantId);
      expect([v?.artist, v?.colorist]).toContain(artist.name);
      expect(artist.cardDefIds).toContain(v?.cardDefId);
    }
  }
});

test("historical changes keep their source patch date and original card ID", () => {
  expect(history.length).toBe(cards.reduce((n, c) => n + c.changeHistory.length, 0));
  expect(history.map((h) => h.releasedAt)).toEqual(
    history
      .map((h) => h.releasedAt)
      .sort()
      .reverse(),
  );
  for (const change of history) {
    const { cardDefId, patchId, releasedAt, notesUrl } = change;
    expect(patches).toContainEqual(expect.objectContaining({ patchId, releasedAt, notesUrl }));
    expect(cards.find((c) => c.cardDefId === cardDefId)?.changeHistory).toContainEqual({
      patchId,
      change: change.change,
    });
  }
});

test("empty snapshots and cards without confirmed series have no placeholder records", () => {
  expect(buildCatalogMetadata([], [], [], [])).toEqual({
    variants: [],
    artists: [],
    series: [],
    history: [],
  });
  for (const patch of [{ collectible: false }, { series: null }, { status: "unreleased" as const }]) {
    const sample = { ...cards[0], series: 1, ...patch };
    expect(buildCatalogMetadata([sample], [], patches, []).series).toEqual([]);
  }
});

test("only released cards contribute to public variant and artist indexes", () => {
  const variant = variants[0];
  for (const status of ["unreleased", "removed"] as const) {
    const card = { ...cards[0], cardDefId: variant.cardDefId, artist: "Test Artist", status };
    const result = buildCatalogMetadata([card], [], patches, [variant]);
    expect(result.variants).toEqual([]);
    expect(result.artists).toEqual([]);
  }
});

test("a credit applying to the card and variant is indexed once", () => {
  const variant = { ...variants[0], artist: "Test Artist", colorist: "Test Artist" };
  const original = cards.find((c) => c.cardDefId === variant.cardDefId);
  if (!original) throw Error("Missing variant parent");
  const sample = { ...original, artist: "Test Artist", colorist: null };
  expect(buildCatalogMetadata([sample], [], patches, [variant]).artists).toEqual([
    {
      slug: "test-artist",
      name: "Test Artist",
      cardDefIds: [sample.cardDefId],
      variantIds: [variant.variantId],
    },
  ]);
});

test("reject ambiguous, unsourced, and dangling metadata before publication", () => {
  const build = (records: unknown) => buildCatalogMetadata(cards, locations, patches, records);
  const v = variants[0];
  expect(() => build([v, v])).toThrow(/Duplicate variant ID/);
  expect(() => build([v, { ...v, variantId: "other" }])).toThrow(/Duplicate variant slug/);
  expect(() => build([{ ...v, cardDefId: "UnknownCard" }])).toThrow(/Unknown card/);
  expect(() => build([{ ...v, sourceUrl: "http://example.invalid" }])).toThrow();
  expect(() => build([{ ...v, art: "unlicensed" }])).toThrow();
  expect(() => build([{ ...v, artist: "Démo", colorist: "Demo" }])).toThrow(/Ambiguous artist slug/);
  expect(() => buildCatalogMetadata(cards, locations, [], [])).toThrow(/Unknown patch/);
  const card = { ...cards[0], changeHistory: [{ patchId: "unknown", change: "Synthetic" }] };
  expect(() => buildCatalogMetadata([card], [], patches, [])).toThrow(/Unknown history patch/);
});
