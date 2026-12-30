import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { cards } from "@opensnaptracker/cards";
import { encodeDeck } from "@opensnaptracker/deckcode";
import { expect, test } from "vitest";
import { createServer, inputs } from "./dist/index.js";

test("all seven tools through the SDK using a local read adapter", async () => {
  const ids = cards.slice(0, 12).map((c) => c.cardDefId);
  const metrics = {
    games: 100,
    win_rate: 0.5,
    win_rate_ci95: { low: 0.4, high: 0.6 },
    cube_rate: 0.3,
    computed_at: new Date().toISOString(),
  };
  const server = createServer(async (_route, p) =>
    p.view
      ? { matchups: [{ archetype_a: "A", archetype_b: "B", ...metrics }] }
      : { decks: [{ cards: ids, ...metrics }] },
  );
  const client = new Client({ name: "test", version: "1.0.0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  expect((await client.listTools()).tools).toHaveLength(7);
  const args = [
    { query: "Yondu" },
    { id: "Yondu" },
    { code: encodeDeck(ids) },
    { cards: ids },
    {},
    { owned: ids.slice(1), maxMissing: 1 },
    {},
  ];
  for (const [i, name] of Object.keys(inputs).entries()) {
    const r = await client.callTool({ name, arguments: args[i] });
    expect(r.isError, JSON.stringify(r)).not.toBe(true);
    expect(JSON.stringify(r.content)).toContain(
      i === 6 ? "archetype_a" : i === 5 ? "missing" : i === 4 ? "computed_at" : "Yondu",
    );
  }
  await client.close();
  await server.close();
});
