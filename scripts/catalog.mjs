import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
  buildCatalogMetadata,
  cardSchema,
  idSchema,
  locationSchema,
  patchSchema,
  variantSchema,
} from "../packages/cards/dist/index.js";

const root = join(import.meta.dirname, "..");
const sources = join(root, "packages/cards/src");
const tables = {
  patches: ["patchId", patchSchema.strict()],
  cards: [
    "cardDefId",
    cardSchema
      .extend({ changeHistory: cardSchema.shape.changeHistory.element.strict().array().min(1) })
      .strict(),
  ],
  locations: ["locationDefId", locationSchema.strict()],
  variants: ["variantId", variantSchema],
};
const names = [...Object.keys(tables), "aliases"];

function object(value, key) {
  assert(value && typeof value === "object" && !Array.isArray(value), `Expected an object for ${key}`);
}

function official(url) {
  assert(/^https:\/\/marvelsnap\.com\/[a-z0-9-]+\/$/.test(url), `Expected an official article URL: ${url}`);
}

function validate(catalog) {
  const { cards, patches, variants, aliases } = catalog;
  const parsed = {};
  for (const [name, [, schema]] of Object.entries(tables)) {
    parsed[name] = schema.array().parse(catalog[name]);
  }
  buildCatalogMetadata(parsed.cards, parsed.locations, parsed.patches, parsed.variants);
  const links = new Set();
  for (const patch of patches) {
    official(patch.notesUrl);
    assert(!links.has(patch.notesUrl), `Duplicate patch source: ${patch.notesUrl}`);
    links.add(patch.notesUrl);
    if (/^\d{4}-\d{2}-\d{2}$/.test(patch.patchId))
      assert(patch.patchId === patch.releasedAt, `Patch date mismatch: ${patch.patchId}`);
  }
  for (const variant of variants) official(variant.sourceUrl);
  const dates = new Map(patches.map((p) => [p.patchId, p.releasedAt]));
  const ids = new Set(cards.map((c) => c.cardDefId));
  const slugs = new Set(cards.map((c) => c.slug));
  for (const card of cards) {
    assert(!ids.has(card.slug) || card.slug === card.cardDefId, `Ambiguous card slug: ${card.slug}`);
    const changes = new Set();
    for (const { patchId, change } of card.changeHistory) {
      assert(change.trim() && !changes.has(patchId), `Empty or duplicate change for ${card.cardDefId}`);
      assert(dates.get(patchId) <= dates.get(card.lastChangedPatch), `Stale history for ${card.cardDefId}`);
      changes.add(patchId);
    }
    assert(changes.has(card.lastChangedPatch), `Missing latest change for ${card.cardDefId}`);
  }
  object(aliases, "aliases");
  for (const [alias, id] of Object.entries(aliases)) {
    idSchema.parse(alias);
    assert(!ids.has(alias) && !slugs.has(alias) && ids.has(id), `Invalid alias: ${alias}`);
  }
  return dates;
}

function preserve(old, row, dates) {
  assert(old.slug === row.slug, `Cannot change slug: ${old.slug}`);
  if (old.patchId) {
    assert(
      old.releasedAt === row.releasedAt && old.kind === row.kind,
      `Cannot change patch date or kind ${old.patchId}`,
    );
    assert(!old.notesSha256 || row.notesSha256, `Missing reviewed hash for ${old.patchId}`);
  }
  if (old.variantId) assert(old.cardDefId === row.cardDefId, `Cannot reassign variant: ${old.variantId}`);
  if (old.lastChangedPatch) {
    assert(dates.get(row.lastChangedPatch) >= dates.get(old.lastChangedPatch), `Patch rollback: ${old.slug}`);
  }
  for (const prior of old.changeHistory ?? []) {
    assert(
      row.changeHistory.some((h) => isDeepStrictEqual(h, prior)),
      `Lost change history: ${old.slug}`,
    );
  }
}

// Add or replace whole reviewed records. Absence never deletes an entity or remaps an alias.
function merge(current, input) {
  object(input, "catalog");
  for (const key of Object.keys(input)) assert(names.includes(key), `Unknown catalog section: ${key}`);
  const result = {};
  const changes = {};
  let dates = validate(current);
  for (const [name, [id, schema]] of Object.entries(tables)) {
    const rows = new Map(current[name].map((row) => [row[id], row]));
    const seen = new Set();
    changes[name] = [];
    const updates = Object.hasOwn(input, name) ? input[name] : [];
    schema.array().parse(updates);
    for (const row of updates) {
      const key = row[id];
      assert(!seen.has(key), `Duplicate ${name} ID: ${key}`);
      seen.add(key);
      const old = rows.get(key);
      if (old) preserve(old, row, dates);
      if (!isDeepStrictEqual(old, row)) changes[name].push(key);
      rows.set(key, row);
    }
    result[name] = [...rows.values()];
    if (name === "patches") {
      if (changes.patches.length) result.patches.sort((a, b) => b.releasedAt.localeCompare(a.releasedAt));
      dates = new Map(result.patches.map((p) => [p.patchId, p.releasedAt]));
    }
  }
  if (Object.hasOwn(input, "aliases")) object(input.aliases, "aliases");
  result.aliases = { ...current.aliases, ...input.aliases };
  changes.aliases = [];
  for (const [alias, id] of Object.entries(input.aliases ?? {})) {
    if (Object.hasOwn(current.aliases, alias)) {
      assert(current.aliases[alias] === id, `Cannot remap alias: ${alias}`);
    } else changes.aliases.push(alias);
  }
  validate(result);
  return { result, changes };
}

// Stage and format every affected file before touching the source snapshot.
function commit(dir, result, changed, originals) {
  const stage = mkdtempSync(join(dir, ".review-"));
  const replaced = [];
  try {
    const files = changed.map((name) => join(stage, `${name}.json`));
    for (const name of changed) writeFileSync(join(stage, `${name}.json`), JSON.stringify(result[name]));
    execFileSync(
      process.execPath,
      [
        join(root, "node_modules/@biomejs/biome/bin/biome"),
        "format",
        "--write",
        "--config-path",
        join(root, "biome.json"),
        ...files,
      ],
      { cwd: root },
    );
    for (const name of changed) {
      assert.deepEqual(JSON.parse(readFileSync(join(stage, `${name}.json`), "utf8")), result[name]);
    }
    for (const name of names) {
      assert(readFileSync(join(dir, `${name}.json`), "utf8") === originals[name], `Concurrent edit: ${name}`);
    }
    for (const name of changed) {
      const file = `${name}.json`;
      renameSync(join(stage, file), join(dir, file));
      replaced.push(name);
    }
  } catch (error) {
    for (const name of replaced) writeFileSync(join(dir, `${name}.json`), originals[name]);
    throw error;
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

export function review(input = {}, write = false, dir = sources) {
  const originals = {};
  const current = {};
  for (const name of names) {
    originals[name] = readFileSync(join(dir, `${name}.json`), "utf8");
    current[name] = JSON.parse(originals[name]);
  }
  const { result, changes } = merge(current, input);
  const changed = names.filter((name) => changes[name].length);
  if (write && changed.length) commit(dir, result, changed, originals);
  const totals = Object.fromEntries(names.map((name) => [name, Object.keys(result[name]).length]));
  return { written: write ? changed : [], changes, totals };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [path, option, ...extra] = process.argv.slice(2);
  if (path?.startsWith("-") || (option !== undefined && option !== "--write") || extra.length)
    throw Error("Usage: node scripts/catalog.mjs [reviewed.json [--write]]");
  const input = path ? JSON.parse(readFileSync(path, "utf8")) : {};
  console.log(JSON.stringify(review(input, option === "--write"), null, 2));
}
