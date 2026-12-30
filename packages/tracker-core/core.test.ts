import { expect, test, vi } from "vitest";
import files from "../../fixtures/state.json";
import { hashIdentity, parseState, upload, validateUpload } from "./dist/index.js";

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
    { opponentRevealed: ["Unknown"] },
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
