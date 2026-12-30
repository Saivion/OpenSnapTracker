import { z } from "zod";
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
export function getCard(id: string) {
  return byId.get(id) ?? cards.find((c) => c.slug === id);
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
  return cards.filter(
    (c) =>
      [c.name, c.abilityText, c.cardDefId].join(" ").toLowerCase().includes(query.trim().toLowerCase()) &&
      (["cost", "power", "series", "artist", "status"] as const).every(
        (k) => filters[k] === undefined || filters[k] === c[k],
      ) &&
      (!filters.ability || c.abilities.includes(filters.ability)) &&
      (!filters.owned || filters.owned.has(c.cardDefId)),
  );
}
// Shared wire schemas let the codec depend only on this package.
export const deckSchema = z.object({ Cards: z.array(z.object({ CardDefId: idSchema })).length(12) });
export const compactSchema = z.array(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,95}[0-9A-F]$/)).length(12);
