import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  artists,
  canonicalCardId,
  getCard,
  history,
  idSchema,
  isCollectibleCardId,
  locations,
  patches,
  searchCards,
  series,
  variants,
} from "@opensnaptracker/cards";
import { clipboard, decodeDeck, encodeDeck } from "@opensnaptracker/deckcode";
import { z } from "zod";

const deck = z.object({
  cards: z.array(idSchema).length(12),
  name: z.string().optional(),
  slug: z.string().optional(),
});
const stats = z.object({
  games: z.int().nonnegative(),
  win_rate: z.number().min(0).max(1),
  win_rate_ci95: z.object({ low: z.number(), high: z.number() }),
  cube_rate: z.number(),
  computed_at: z.iso.datetime(),
});
const filters = {
  window: z.enum(["7d", "ota", "season", "patch"]).default("7d"),
  mode: z.enum(["ranked", "conquest"]).default("ranked"),
};
const lookup = z.string().trim().min(1).max(100);
const query = z.string().trim().max(100).default("");
const pagination = {
  offset: z.int().nonnegative().default(0).describe("Skip this many matches."),
  limit: z.int().min(1).max(50).default(20).describe("Return up to 50 matches. Default 20."),
};
function page<T>(rows: readonly T[], { offset, limit }: { offset: number; limit: number }) {
  return rows.slice(offset, offset + limit);
}
function matches(term: string, ...fields: (string | null)[]) {
  return fields.join(" ").toLowerCase().includes(term.toLowerCase());
}
export const inputs = {
  search_cards: z.object({
    ...pagination,
    query,
    cost: z.int().optional(),
    series: z.int().optional(),
    ability: lookup.optional(),
    artist: lookup.optional().describe("Artist name or slug, including variant credits."),
  }),
  get_card: z.object({ id: lookup }),
  search_locations: z.object({ ...pagination, query }),
  get_location: z.object({ id: lookup }),
  list_patches: z.object({ ...pagination, kind: z.enum(["patch", "ota"]).optional() }),
  get_card_history: z.object({ ...pagination, id: lookup }),
  search_variants: z.object({
    ...pagination,
    query,
    card: lookup.optional().describe("Card ID, legacy ID or slug."),
  }),
  search_artists: z.object({ ...pagination, query }),
  list_series: z.object(pagination),
  decode_deck_code: z.object({ code: z.string().max(65536) }),
  encode_deck_code: z.object({
    cards: deck.shape.cards,
    format: z.enum(["json", "compact"]).default("json"),
  }),
  get_meta_decks: z.object({
    ...filters,
    ...pagination,
    provisional: z.boolean().default(false),
    bots: z.boolean().default(false),
  }),
  recommend_decks_for_collection: z.object({
    ...pagination,
    owned: z.array(idSchema).max(5000),
    maxMissing: z.int().min(0).max(2).default(0),
  }),
  get_matchups: z.object({ ...filters, ...pagination }),
};
export type Tool = keyof typeof inputs;
export type Read = (route: "meta" | "decks", params: Record<string, string>) => Promise<unknown>;
export function publicRead(token?: string): Read {
  return async (route, params) => {
    const url = new URL(`https://api.opensnaptracker.com/v1/${route}`);
    url.search = new URLSearchParams(params).toString();
    const response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    });
    if (!response.ok) throw new Error(`Public data unavailable (${response.status})`);
    return response.json();
  };
}
export function recommend(decks: z.infer<typeof deck>[], owned: string[], maxMissing: number) {
  const have = new Set(owned.map(canonicalCardId));
  return decks
    .flatMap((source) => {
      const d = { ...source, cards: source.cards.map(canonicalCardId) };
      const missing = d.cards.filter((id) => !have.has(id));
      if (missing.length > maxMissing) return [];
      const pool = [...have].filter((id) => !d.cards.includes(id) && isCollectibleCardId(id));
      const substitutions = missing.map((id) => {
        const card = getCard(id);
        const index = pool.findIndex((x) => getCard(x)?.cost === card?.cost);
        return { missing: id, sameCost: index < 0 ? null : pool.splice(index, 1)[0] };
      });
      return [{ ...d, missing, substitutions }];
    })
    .sort((a, b) => a.missing.length - b.missing.length);
}
export async function execute(tool: Tool, value: unknown, read: Read = publicRead()) {
  switch (tool) {
    case "search_cards": {
      const { artist, ...p } = inputs.search_cards.parse(value);
      const credited =
        artist && artists.find((a) => a.slug === artist || a.name.toLowerCase() === artist.toLowerCase());
      if (artist && !credited) return [];
      return page(
        searchCards(p.query, p).filter(
          (c) =>
            (!credited || credited.cardDefIds.includes(c.cardDefId)) &&
            (p.series === undefined || isCollectibleCardId(c.cardDefId)),
        ),
        p,
      );
    }
    case "get_card":
      return getCard(inputs.get_card.parse(value).id) ?? null;
    case "search_locations": {
      const p = inputs.search_locations.parse(value);
      return page(
        locations.filter((l) => matches(p.query, l.name, l.slug, l.locationDefId, l.description)),
        p,
      );
    }
    case "get_location": {
      const { id } = inputs.get_location.parse(value);
      return locations.find((l) => l.locationDefId === id || l.slug === id) ?? null;
    }
    case "list_patches": {
      const p = inputs.list_patches.parse(value);
      const rows = patches.filter((patch) => !p.kind || p.kind === patch.kind);
      return page(
        rows.sort((a, b) => b.releasedAt.localeCompare(a.releasedAt)),
        p,
      );
    }
    case "get_card_history": {
      const p = inputs.get_card_history.parse(value);
      const card = getCard(p.id);
      return card
        ? page(
            history.filter((h) => h.cardDefId === card.cardDefId),
            p,
          )
        : null;
    }
    case "search_variants": {
      const p = inputs.search_variants.parse(value);
      const card = p.card ? getCard(p.card) : undefined;
      if (p.card && !card) return [];
      return page(
        variants.filter(
          (v) =>
            (!card || v.cardDefId === card.cardDefId) &&
            matches(p.query, v.variantId, v.slug, v.name, v.artist, v.colorist, v.rarity),
        ),
        p,
      );
    }
    case "search_artists": {
      const p = inputs.search_artists.parse(value);
      return page(
        artists.filter((a) => matches(p.query, a.name, a.slug)),
        p,
      ).map((a) => ({
        name: a.name,
        slug: a.slug,
        cardCount: a.cardDefIds.length,
        variantCount: a.variantIds.length,
      }));
    }
    case "list_series":
      return page(series, inputs.list_series.parse(value)).map((s) => ({
        name: s.name,
        slug: s.slug,
        series: s.series,
        cardCount: s.cardDefIds.length,
      }));
    case "decode_deck_code":
      return decodeDeck(inputs.decode_deck_code.parse(value).code);
    case "encode_deck_code": {
      const p = inputs.encode_deck_code.parse(value);
      return { code: encodeDeck(p.cards, p.format), clipboard: clipboard(p.cards, p.format) };
    }
    case "get_meta_decks": {
      const p = inputs.get_meta_decks.parse(value);
      const data = z.object({ decks: z.array(deck.extend(stats.shape)) }).parse(
        await read("meta", {
          window: p.window,
          mode: p.mode,
          bots: String(p.bots),
          provisional: String(p.provisional),
        }),
      );
      return { decks: page(data.decks, p) };
    }
    case "recommend_decks_for_collection": {
      const p = inputs.recommend_decks_for_collection.parse(value);
      const data = z.object({ decks: z.array(deck) }).parse(await read("decks", {}));
      return page(recommend(data.decks, p.owned, p.maxMissing), p);
    }
    case "get_matchups": {
      const p = inputs.get_matchups.parse(value);
      const data = z
        .object({ matchups: z.array(stats.extend({ archetype_a: z.string(), archetype_b: z.string() })) })
        .parse(await read("meta", { mode: p.mode, window: p.window, view: "matchups" }));
      return { matchups: page(data.matchups, p) };
    }
  }
}
export const descriptions: Record<Tool, string> = {
  search_cards: "Search the bundled historical Marvel Snap card catalog.",
  get_card: "Look up a card by ID, legacy ID or slug.",
  search_locations: "Search the bundled locations by name, ID, slug or effect text.",
  get_location: "Look up a location by ID or slug.",
  list_patches: "List catalog patch and balance update dates and source links, newest first.",
  get_card_history: "Read historical changes and sources by card ID, legacy ID or slug.",
  search_variants: "Search verified variant metadata by card, variant name, rarity or credit. No artwork.",
  search_artists: "Find artists by name or slug and count verified card and variant credits.",
  list_series: "List known card series and counts. Pass the series number to search_cards.",
  decode_deck_code: "Decode a clipboard block and flag unknown cards.",
  encode_deck_code: "Encode twelve different card IDs.",
  get_meta_decks: "Read deck samples with confidence intervals. Public data is delayed seven days.",
  recommend_decks_for_collection: "Filter public decks locally and suggest same-cost replacements.",
  get_matchups: "Read archetype matchup samples with intervals.",
};
export function createServer(read: Read = publicRead()) {
  const server = new McpServer({ name: "opensnaptracker", version: "0.1.0" });
  for (const key of Object.keys(inputs) as Tool[]) {
    const inputSchema: z.ZodObject = inputs[key];
    server.registerTool(
      key,
      { description: descriptions[key], inputSchema, annotations: { readOnlyHint: true } },
      async (args) => {
        const data = await execute(key, args, read);
        return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
      },
    );
  }
  return server;
}
