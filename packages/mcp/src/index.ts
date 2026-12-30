import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getCard, idSchema, searchCards } from "@opensnaptracker/cards";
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
export const inputs = {
  search_cards: z.object({
    query: z.string().max(100).default(""),
    cost: z.int().optional(),
    series: z.int().optional(),
    ability: z.string().optional(),
  }),
  get_card: z.object({ id: z.string().min(1).max(100) }),
  decode_deck_code: z.object({ code: z.string().max(65536) }),
  encode_deck_code: z.object({
    cards: deck.shape.cards,
    format: z.enum(["json", "compact"]).default("json"),
  }),
  get_meta_decks: z.object({
    ...filters,
    provisional: z.boolean().default(false),
    bots: z.boolean().default(false),
  }),
  recommend_decks_for_collection: z.object({
    owned: z.array(idSchema).max(5000),
    maxMissing: z.int().min(0).max(2).default(0),
  }),
  get_matchups: z.object(filters),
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
  const have = new Set(owned);
  return decks
    .flatMap((d) => {
      const missing = d.cards.filter((id) => !have.has(id));
      if (missing.length > maxMissing) return [];
      const pool = owned.filter((id) => !d.cards.includes(id) && getCard(id));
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
      const p = inputs.search_cards.parse(value);
      return searchCards(p.query, p);
    }
    case "get_card":
      return getCard(inputs.get_card.parse(value).id) ?? null;
    case "decode_deck_code":
      return decodeDeck(inputs.decode_deck_code.parse(value).code);
    case "encode_deck_code": {
      const p = inputs.encode_deck_code.parse(value);
      return { code: encodeDeck(p.cards, p.format), clipboard: clipboard(p.cards, p.format) };
    }
    case "get_meta_decks": {
      const p = inputs.get_meta_decks.parse(value);
      return z.object({ decks: z.array(deck.extend(stats.shape)) }).parse(
        await read("meta", {
          window: p.window,
          mode: p.mode,
          bots: String(p.bots),
          provisional: String(p.provisional),
        }),
      );
    }
    case "recommend_decks_for_collection": {
      const p = inputs.recommend_decks_for_collection.parse(value);
      const data = z.object({ decks: z.array(deck) }).parse(await read("decks", {}));
      return recommend(data.decks, p.owned, p.maxMissing);
    }
    case "get_matchups": {
      const p = inputs.get_matchups.parse(value);
      return z
        .object({ matchups: z.array(stats.extend({ archetype_a: z.string(), archetype_b: z.string() })) })
        .parse(await read("meta", { ...p, view: "matchups" }));
    }
  }
}
const descriptions: Record<Tool, string> = {
  search_cards: "Search the bundled historical Marvel Snap card catalog.",
  get_card: "Look up a card by ID or slug.",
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
