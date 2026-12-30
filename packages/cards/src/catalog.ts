import { z } from "zod";
import type { Card, locationSchema, patchSchema } from "./index.js";

const label = z.string().trim().min(1);
export const variantSchema = z.strictObject({
  variantId: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  slug: z
    .string()
    .max(100)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  cardDefId: z.string().regex(/^[A-Za-z0-9_]{1,96}$/),
  name: label,
  artist: label.nullable(),
  colorist: label.nullable(),
  rarity: label.nullable(),
  releasedAt: z.iso.date().nullable(),
  sourceUrl: z.url({ protocol: /^https$/ }),
});

export type Variant = z.infer<typeof variantSchema>;
export type Artist = { slug: string; name: string; cardDefIds: string[]; variantIds: string[] };
export type Series = { slug: string; name: string; series: number; cardDefIds: string[] };
export type CardChange = {
  cardDefId: string;
  patchId: string;
  change: string;
  releasedAt: string;
  notesUrl: string;
};

function unique<T>(rows: readonly T[], key: (row: T) => string, field: string) {
  const seen = new Set<string>();
  for (const row of rows) {
    const value = key(row);
    if (seen.has(value)) throw Error(`Duplicate ${field}: ${value}`);
    seen.add(value);
  }
  return seen;
}

function artistSlug(name: string) {
  const slug = name
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!slug || slug.length > 100) throw Error(`Invalid artist slug for ${name}`);
  return slug;
}

// Build the public indices from the same immutable snapshot used for lookups.
// Do not invent missing credits, release dates or change records.
export function buildCatalogMetadata(
  cards: readonly Card[],
  locations: readonly z.infer<typeof locationSchema>[],
  patches: readonly z.infer<typeof patchSchema>[],
  rawVariants: unknown,
) {
  const records = variantSchema.array().parse(rawVariants);
  const ids = unique(cards, (c) => c.cardDefId, "card ID");
  unique(cards, (c) => c.slug, "card slug");
  unique(locations, (l) => l.locationDefId, "location ID");
  unique(locations, (l) => l.slug, "location slug");
  unique(records, (v) => v.variantId, "variant ID");
  unique(records, (v) => v.slug, "variant slug");
  unique(patches, (p) => p.patchId, "patch ID");

  const notes = new Map(patches.map((p) => [p.patchId, p]));
  const history: CardChange[] = [];
  const released = new Set<string>();
  const groups = new Map<number, Series>();
  const credits = new Map<string, Artist>();

  function credit(name: string | null, cardDefId: string, variantId?: string) {
    if (!name) return;
    const slug = artistSlug(name);
    const entry: Artist = credits.get(slug) ?? { slug, name, cardDefIds: [], variantIds: [] };
    if (entry.name !== name) throw Error(`Ambiguous artist slug: ${slug}`);
    if (!entry.cardDefIds.includes(cardDefId)) entry.cardDefIds.push(cardDefId);
    if (variantId && !entry.variantIds.includes(variantId)) entry.variantIds.push(variantId);
    credits.set(slug, entry);
  }

  for (const item of [...cards, ...locations]) {
    if (!notes.has(item.lastChangedPatch))
      throw Error(`Unknown patch for ${item.slug}: ${item.lastChangedPatch}`);
  }
  for (const card of cards) {
    const { cardDefId, series } = card;
    for (const { patchId, change } of card.changeHistory) {
      const note = notes.get(patchId);
      if (!note) throw Error(`Unknown history patch for ${cardDefId}: ${patchId}`);
      history.push({ cardDefId, patchId, change, releasedAt: note.releasedAt, notesUrl: note.notesUrl });
    }
    if (card.status !== "released") continue;
    released.add(cardDefId);
    if (card.collectible && series !== null) {
      const group: Series = groups.get(series) ?? {
        series,
        name: `Series ${series}`,
        slug: `series-${series}`,
        cardDefIds: [],
      };
      group.cardDefIds.push(cardDefId);
      groups.set(series, group);
    }
    credit(card.artist, cardDefId);
    credit(card.colorist, cardDefId);
  }
  const variants: Variant[] = [];
  for (const v of records) {
    if (!ids.has(v.cardDefId)) throw Error(`Unknown card for ${v.variantId}: ${v.cardDefId}`);
    if (!released.has(v.cardDefId)) continue;
    variants.push(v);
    credit(v.artist, v.cardDefId, v.variantId);
    credit(v.colorist, v.cardDefId, v.variantId);
  }
  return {
    variants,
    artists: [...credits.values()].sort((a, b) => a.slug.localeCompare(b.slug, "en")),
    series: [...groups.values()].sort((a, b) => a.series - b.series),
    history: history.sort((a, b) => b.releasedAt.localeCompare(a.releasedAt)),
  };
}
