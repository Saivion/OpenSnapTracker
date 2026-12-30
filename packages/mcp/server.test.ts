import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { cards } from "@opensnaptracker/cards";
import { encodeDeck } from "@opensnaptracker/deckcode";
import { expect, test, vi } from "vitest";
import { createServer, execute, inputs, recommend, type Tool } from "./dist/index.js";

test("all 14 tools through the SDK, with only three hosted reads", async () => {
  const ids = cards
    .filter((c) => c.collectible && c.status === "released")
    .slice(0, 12)
    .map((c) => c.cardDefId);
  const metrics = {
    games: 100,
    win_rate: 0.5,
    win_rate_ci95: { low: 0.4, high: 0.6 },
    cube_rate: 0.3,
    computed_at: new Date().toISOString(),
  };
  const read = vi.fn(async (_route: string, p: Record<string, string>) =>
    p.view
      ? { matchups: [{ archetype_a: "A", archetype_b: "B", ...metrics }] }
      : { decks: [{ cards: ids, ...metrics }] },
  );
  const server = createServer(read);
  const client = new Client({ name: "test", version: "1.0.0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  try {
    const cases: Record<Tool, [Record<string, unknown>, string]> = {
      search_cards: [{ query: "Yondu" }, "Yondu"],
      get_card: [{ id: "MisterSinister" }, "MrSinister"],
      search_locations: [{ query: "Weirdworld" }, "Weirdworld"],
      get_location: [{ id: "weirdworld" }, "Weirdworld"],
      list_patches: [{ kind: "ota" }, "notesUrl"],
      get_card_history: [{ id: "MisterSinister" }, "MrSinister"],
      search_variants: [{ card: "dazzler" }, "Dan Hipp"],
      search_artists: [{ query: "dan-hipp" }, "Dan Hipp"],
      list_series: [{}, "cardCount"],
      decode_deck_code: [{ code: encodeDeck(ids) }, ids[0]],
      encode_deck_code: [{ cards: ids }, "clipboard"],
      get_meta_decks: [{}, "computed_at"],
      recommend_decks_for_collection: [{ owned: ids.slice(1), maxMissing: 1 }, "missing"],
      get_matchups: [{}, "archetype_a"],
    };
    expect((await client.listTools()).tools.map((t) => t.name).sort()).toEqual(Object.keys(cases).sort());
    for (const [name, [args, marker]] of Object.entries(cases)) {
      const r = await client.callTool({ name, arguments: args });
      expect(r.isError, JSON.stringify(r)).not.toBe(true);
      expect(JSON.stringify(r.content), name).toContain(marker);
    }
    expect(read).toHaveBeenCalledTimes(3);
  } finally {
    await client.close();
    await server.close();
  }
});

test("bounded pages and unknown catalog entries", async () => {
  expect(await execute("search_cards", {})).toHaveLength(20);
  expect(await execute("search_cards", { limit: 1, offset: 2 })).toEqual([cards[2]]);
  expect(await execute("search_cards", { artist: "dan-hipp" })).toContainEqual(
    expect.objectContaining({ cardDefId: "Dazzler" }),
  );
  expect(await execute("search_variants", { card: "unknown-id" })).toEqual([]);
  expect(await execute("get_card_history", { id: "unknown-id" })).toBeNull();
  expect(await execute("get_location", { id: "unknown-id" })).toBeNull();
  expect(inputs.search_artists.safeParse({ limit: 51 }).success).toBe(false);
  expect(inputs.search_locations.safeParse({ offset: -1 }).success).toBe(false);
});

test("legacy and current IDs are the same card in recommendations", () => {
  expect(recommend([{ cards: ["MrSinister"] }], ["MisterSinister"], 0)).toMatchObject([{ missing: [] }]);
  expect(recommend([{ cards: ["MisterSinister"] }], ["MrSinister"], 0)).toMatchObject([{ missing: [] }]);
});
