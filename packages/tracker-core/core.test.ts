import { expect, test, vi } from "vitest";
import files from "../../fixtures/state.json";
import {
  collectionSchema,
  hashIdentity,
  parseState,
  unknownCollectionIds,
  unknownMatchIds,
  upload,
  validateUpload,
} from "./dist/index.js";

const salt = "a".repeat(32);
test("missing or malformed files do not create results", async () => {
  for (const f of [{}, { "GameState.json": "{" }, { "ShopClientState.json": null }]) {
    expect(await parseState(f, salt)).toMatchObject({ owned: [], match: null, remaining: [] });
  }
});
test("only allowlisted fields leave the parser", async () => {
  const state = await parseState(files, salt);
  expect(state.match).toBeTruthy();
  expect(state.remaining).toHaveLength(9);
  expect(state.owned).toHaveLength(12);
  expect(state.decks).toHaveLength(2);
  expect(state.botHint).toBe(true);
  expect(JSON.stringify(state)).not.toMatch(/local#123|bot-123/);
  expect(state.match?.opponentHash).not.toBe(await hashIdentity("bot-123", "b".repeat(32), "opponent"));
  const now = Date.parse("2026-12-30T00:00:00Z");
  expect(validateUpload(state.match, now).success).toBe(true);
  for (const obj of [
    { cubesDelta: 9 },
    { schemaVersion: 2 },
    { name: "private" },
    { opponentRevealed: ["bad id"] },
    { playedAt: "2026-12-30T01:00:00Z" },
    { playedAt: "2026-12-20T00:00:00Z" },
  ])
    expect(validateUpload({ ...state.match, ...obj }, now).success).toBe(false);
});
test("no requests without opt-in, token and valid data", async () => {
  const state = await parseState(files, salt),
    send = vi.fn(async () => new Response(null, { status: 202 }));
  const options = { optIn: true, token: "example", kind: "matches" as const };
  expect(await upload(state, { ...options, optIn: false }, send)).toBe(false);
  expect(await upload(state, { ...options, token: "" }, send)).toBe(false);
  await expect(upload({ ...state, match: null }, options, send)).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
  if (state.match) state.match.playedAt = new Date().toISOString();
  expect(await upload(state, options, send)).toBe(true);
  expect(await upload(state, { ...options, kind: "collection" }, send)).toBe(true);
  expect(send).toHaveBeenCalledTimes(2);
});

test("aliases normalize before ownership checks, deduplication and draw tracking", async () => {
  const state = await parseState(
    {
      ...files,
      "GameState.json": { ...files["GameState.json"], DrawnCards: ["MrSinister"] },
    },
    salt,
  );
  expect(state.owned).toContain("MrSinister");
  expect(state.decks[0]).toContain("MrSinister");
  expect(state.remaining).not.toContain("MrSinister");
  expect(state.remaining).toHaveLength(11);
  expect(state.match?.playerCards).toContain("MrSinister");
  const duplicate = ["MisterSinister", "MrSinister"];
  expect(collectionSchema.safeParse({ schemaVersion: 1, owned: duplicate }).success).toBe(false);
  const playerCards = [...duplicate, ...state.owned.filter((id) => id !== "MrSinister").slice(0, 10)];
  expect(validateUpload({ ...state.match, playerCards }, Date.parse("2026-12-30T00:00:00Z")).success).toBe(
    false,
  );
});

test("new cards survive valid uploads and report once across player, opponent and turn fields", async () => {
  const parsed = collectionSchema.parse({ schemaVersion: 1, owned: ["MisterSinister", "NewCard"] });
  expect(parsed.owned).toEqual(["MrSinister", "NewCard"]);
  expect(unknownCollectionIds(parsed)).toEqual(["NewCard"]);
  const state = await parseState(files, salt);
  if (!state.match) throw Error("Missing fixture");
  const uploaded = validateUpload(
    {
      ...state.match,
      playerCards: ["NewCard", ...state.match.playerCards.slice(1)],
      opponentRevealed: ["OtherCard", "NewCard", "MisterSinister"],
      turns: [{ turn: 1, played: ["NewPlay", "NewCard"], drawn: ["NewDraw", "MisterSinister"] }],
    },
    Date.parse("2026-12-30T00:00:00Z"),
  );
  if (!uploaded.success) throw uploaded.error;
  expect(uploaded.data.turns?.[0].drawn).toEqual(["NewDraw", "MrSinister"]);
  expect(unknownMatchIds(uploaded.data)).toEqual(["NewCard", "OtherCard", "NewPlay", "NewDraw"]);
  expect(unknownMatchIds(state.match)).toEqual([]);
  for (const id of ["", "bad id", "a".repeat(97), "https://example.com"]) {
    expect(collectionSchema.safeParse({ schemaVersion: 1, owned: [id] }).success).toBe(false);
  }
});

test("accepted uploads expose pending catalog status when supported", async () => {
  const state = await parseState(files, salt);
  const onAccepted = vi.fn();
  const options = { optIn: true, token: "example", kind: "collection" as const, onAccepted };
  await upload(state, options, async () => Response.json({ catalog_pending: true }, { status: 202 }));
  expect(onAccepted).toHaveBeenLastCalledWith({ catalogPending: true });
  for (const body of [null, "invalid JSON", '{"catalog_pending":"true"}']) {
    await upload(state, options, async () => new Response(body, { status: 202 }));
    expect(onAccepted).toHaveBeenLastCalledWith({ catalogPending: false });
  }
  await expect(upload(state, options, async () => new Response(null, { status: 400 }))).rejects.toThrow();
  expect(onAccepted).toHaveBeenCalledTimes(4);
});
