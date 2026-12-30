import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { review } from "./catalog.mjs";

const patch = {
  patchId: "2025-01-01",
  releasedAt: "2025-01-01",
  kind: "ota",
  notesUrl: "https://marvelsnap.com/test-post/",
};
const card = {
  cardDefId: "Example",
  slug: "example",
  name: "Example",
  cost: 1,
  power: 2,
  abilityText: "",
  abilities: [],
  series: null,
  status: "released",
  releasedAt: null,
  lastChangedPatch: patch.patchId,
  changeHistory: [{ patchId: patch.patchId, change: "Initial record." }],
  artist: null,
  colorist: null,
};
const location = {
  locationDefId: "TestSite",
  slug: "test-site",
  name: "Test Site",
  description: "Test location.",
  rarity: null,
  difficulty: null,
  status: "released",
  lastChangedPatch: patch.patchId,
};
const variant = {
  variantId: "test-art",
  slug: "test-art",
  name: "Test art",
  cardDefId: card.cardDefId,
  artist: "Artist",
  colorist: null,
  rarity: null,
  releasedAt: null,
  sourceUrl: patch.notesUrl,
};
const seed = {
  patches: [patch],
  cards: [card],
  locations: [location],
  variants: [variant],
  aliases: { Past: "Example" },
};
const next = {
  ...patch,
  patchId: "2025-02-01",
  releasedAt: "2025-02-01",
  notesUrl: "https://marvelsnap.com/next/",
};
const update = {
  ...card,
  power: 3,
  lastChangedPatch: next.patchId,
  changeHistory: [{ patchId: next.patchId, change: "Power increased to 3." }, ...card.changeHistory],
};

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "catalog-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [key, value] of Object.entries(seed))
    writeFileSync(join(dir, `${key}.json`), JSON.stringify(value));
  const read = () =>
    Object.fromEntries(Object.keys(seed).map((key) => [key, readFileSync(join(dir, `${key}.json`), "utf8")]));
  return { run: (data, write) => review(data, write, dir), read };
}

test("offline check, preview, formatted upsert, and idempotent replay", (t) => {
  const { run, read } = setup(t);
  const before = read();
  assert.equal(run().totals.cards, 1);
  const payload = {
    patches: [next],
    cards: [update, { ...card, cardDefId: "Other", slug: "other" }],
    aliases: { OldOther: "Other" },
  };
  const preview = run(payload);
  assert.equal(preview.totals.cards, 2);
  assert.deepEqual(preview.changes.cards, ["Example", "Other"]);
  assert.deepEqual(preview.written, []);
  assert.deepEqual(read(), before);
  assert.deepEqual(run(payload, true).written, ["patches", "cards", "aliases"]);
  const after = read();
  assert.match(after.cards, /^\[\n {2}\{/);
  assert.deepEqual(JSON.parse(after.cards)[0], update);
  assert.deepEqual(JSON.parse(after.patches), [next, patch]);
  assert.deepEqual(JSON.parse(after.aliases), { Past: "Example", OldOther: "Other" });
  assert.equal(after.locations, before.locations);
  assert.deepEqual(run(payload, true).written, []);
  assert.deepEqual(read(), after);
});
test("malformed or unreviewed input cannot partly update a snapshot", (t) => {
  const { run, read } = setup(t);
  const before = read();
  for (const bad of [
    { raw: [] },
    { cards: null },
    { cards: [{ ...update, html: "unreviewed" }] },
    {
      cards: [
        {
          ...update,
          changeHistory: [{ ...update.changeHistory[0], unreviewed: true }, ...card.changeHistory],
        },
      ],
    },
    { patches: [{ ...next, notesUrl: "https://marvelsnap.com.example.com/post/" }] },
    { patches: [{ ...next, notesUrl: patch.notesUrl }] },
    { patches: [{ ...next, releasedAt: patch.releasedAt }] },
    { variants: [{ ...variant, sourceUrl: "https://other.example/post/" }] },
    { variants: [{ ...variant, cardDefId: "Unknown", variantId: "unknown", slug: "unknown" }] },
    { locations: [{ ...location, lastChangedPatch: "unknown" }] },
    { cards: [{ ...card, slug: "changed" }] },
    { cards: [{ ...card, cardDefId: "Other" }] },
    { cards: [update, update] },
    { aliases: { example: "Example" } },
    { aliases: { Past: "Missing" } },
    { aliases: { Chain: "Past" } },
    { aliases: { Example: "Example" } },
    { patches: [{ ...patch, releasedAt: "2025-03-30" }] },
  ]) {
    assert.throws(() => run({ patches: [next], ...bad }, true));
    assert.deepEqual(read(), before);
  }
});
test("preserve cited history and reject stale data", (t) => {
  const { run, read } = setup(t);
  const older = {
    ...patch,
    patchId: "2024-01-01",
    releasedAt: "2024-01-01",
    notesUrl: "https://marvelsnap.com/old/",
  };
  const before = read();
  assert.throws(
    () => run({ patches: [next], cards: [{ ...update, changeHistory: [update.changeHistory[0]] }] }, true),
    /Lost change history/,
  );
  assert.throws(
    () => run({ patches: [older], locations: [{ ...location, lastChangedPatch: older.patchId }] }, true),
    /rollback/,
  );
  assert.throws(
    () => run({ patches: [next], cards: [{ ...update, lastChangedPatch: patch.patchId }] }, true),
    /Stale history/,
  );
  assert.deepEqual(read(), before);
});
