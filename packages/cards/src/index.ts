import { z } from "zod";
import oldIds from "./aliases.json" with { type: "json" };
import data from "./cards.json" with { type: "json" };
import sites from "./locations.json" with { type: "json" };
import notes from "./patches.json" with { type: "json" };
export const idSchema = z.string().regex(/^[A-Za-z0-9_]{1,96}$/);
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
export const patchSchema = z.object({
  patchId: slug,
  kind: z.enum(["patch", "ota"]),
  releasedAt: z.iso.date(),
  notesUrl: z.url(),
  notesSha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
});
const status = z.enum(["released", "removed", "unreleased"]);
export const cardSchema = z.object({
  cardDefId: idSchema,
  slug,
  name: z.string().min(1),
  cost: z.int().nonnegative(),
  power: z.int(),
  abilityText: z.string(),
  abilities: z.array(z.string()),
  series: z.int().nonnegative().nullable(),
  collectible: z.boolean().default(true),
  status,
  releasedAt: z.iso.date().nullable(),
  lastChangedPatch: slug,
  changeHistory: z.array(z.object({ patchId: slug, change: z.string() })),
  artist: z.string().nullable(),
  colorist: z.string().nullable(),
});
export const locationSchema = z.object({
  locationDefId: idSchema,
  slug,
  name: z.string(),
  description: z.string(),
  rarity: z.string().nullable(),
  difficulty: z.string().nullable(),
  status,
  lastChangedPatch: slug,
});
export type Card = z.infer<typeof cardSchema>;
export const patches = patchSchema.array().parse(notes);
export const cards = cardSchema.array().parse(data);
export const locations = locationSchema.array().parse(sites);
const byId = new Map(cards.map((c) => [c.cardDefId, c]));
const bySlug = new Map(cards.map((c) => [c.slug, c]));
export const aliases: Readonly<Record<string, string>> = Object.freeze(oldIds);
const oldNames = new Map<string, string[]>();
for (const [legacy, target] of Object.entries(aliases)) {
  idSchema.parse(legacy);
  if (byId.has(legacy) || bySlug.has(legacy) || !byId.has(target))
    throw new Error(`Invalid card alias ${legacy} -> ${target}`);
  oldNames.set(target, [...(oldNames.get(target) ?? []), legacy]);
}
// Aliases are one-hop wire ID migrations. Do not turn URL slugs into game IDs.
export function canonicalCardId(id: string): string {
  return Object.hasOwn(aliases, id) ? aliases[id] : id;
}
export function isKnownCardId(id: string): boolean {
  return byId.has(canonicalCardId(id));
}
export function isCollectibleCardId(id: string): boolean {
  const card = byId.get(canonicalCardId(id));
  return card?.status === "released" && card.collectible;
}
export function getCard(id: string) {
  return byId.get(canonicalCardId(id)) ?? bySlug.get(id);
}
export function searchCards(
  query = "",
  filters: {
    cost?: number;
    power?: number;
    ability?: string;
    series?: number;
    artist?: string;
    status?: Card["status"];
    owned?: ReadonlySet<string>;
  } = {},
) {
  const term = query.trim().toLowerCase();
  const owned = filters.owned && new Set(Array.from(filters.owned, canonicalCardId));
  return cards.filter(
    (c) =>
      [c.name, c.abilityText, c.cardDefId, ...(oldNames.get(c.cardDefId) ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(term) &&
      (["cost", "power", "series", "artist", "status"] as const).every(
        (k) => filters[k] === undefined || filters[k] === c[k],
      ) &&
      (!filters.ability || c.abilities.includes(filters.ability)) &&
      (!owned || owned.has(c.cardDefId)),
  );
}
// Shared wire schemas let the codec depend only on this package.
export const deckSchema = z.object({
  Cards: z.array(z.object({ CardDefId: idSchema.transform(canonicalCardId) })).length(12),
});
export const compactSchema = z.array(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,95}[0-9A-F]$/)).length(12);

import { buildCatalogMetadata } from "./catalog.js";
import variantRecords from "./variants.json" with { type: "json" };

export {
  type Artist,
  buildCatalogMetadata,
  type CardChange,
  type Series,
  type Variant,
  variantSchema,
} from "./catalog.js";
export const { variants, artists, series, history } = buildCatalogMetadata(
  cards,
  locations,
  patches,
  variantRecords,
);
