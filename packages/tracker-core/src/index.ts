import { canonicalCardId, idSchema, isCollectibleCardId, isKnownCardId } from "@opensnaptracker/cards";
import { z } from "zod";
export const schemaVersion = 1;
// Catalog coverage may lag a release. Validate syntax now and check coverage
// separately so a new card cannot erase an otherwise valid match.
const card = idSchema.transform(canonicalCardId);
const unique = (xs: string[]) => xs.length === new Set(xs).size;
const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const collectionSchema = z.strictObject({
  schemaVersion: z.literal(schemaVersion),
  owned: z.array(card).max(5000).refine(unique),
});
export const matchSchema = z
  .strictObject({
    schemaVersion: z.literal(schemaVersion),
    snapIdHash: digest.optional(),
    opponentHash: digest.optional(),
    mode: z.enum(["ranked", "conquest", "ltgm"]),
    playedAt: z.iso.datetime(),
    won: z.boolean(),
    cubesDelta: z.int().min(-8).max(8),
    isBot: z.boolean(),
    playerCards: z.array(card).length(12).refine(unique),
    opponentRevealed: z.array(card).max(100),
    turnsPlayed: z.int().min(1).max(20),
    snappedTurn: z.int().min(1).max(20).nullable(),
    turns: z
      .array(
        z.strictObject({
          turn: z.int().min(1).max(20),
          played: z.array(card).max(32),
          drawn: z.array(card).max(32),
        }),
      )
      .max(20)
      .optional(),
  })
  .superRefine((m, ctx) => {
    if ((m.snappedTurn ?? 0) > m.turnsPlayed) ctx.addIssue({ code: "custom", message: "Invalid snap turn" });
    if ((m.won && m.cubesDelta < 0) || (!m.won && m.cubesDelta > 0))
      ctx.addIssue({ code: "custom", message: "Conflicting outcome" });
  });
export type Match = z.infer<typeof matchSchema>;
export type Collection = z.infer<typeof collectionSchema>;
// Generated cards are valid in reveals and turns, but not in a starting deck.
export function unknownCollectionIds(collection: Pick<Collection, "owned">): string[] {
  return [...new Set(collection.owned.filter((id) => !isCollectibleCardId(id)))];
}
export function unknownMatchIds(match: Pick<Match, "playerCards" | "opponentRevealed" | "turns">): string[] {
  const seen = [
    ...match.opponentRevealed,
    ...(match.turns ?? []).flatMap(({ played, drawn }) => [...played, ...drawn]),
  ];
  return [
    ...new Set([
      ...unknownCollectionIds({ owned: match.playerCards }),
      ...seen.filter((id) => !isKnownCardId(id)),
    ]),
  ];
}
export function validateUpload(input: unknown, now = Date.now()) {
  return matchSchema
    .refine((m) => {
      const age = now - Date.parse(m.playedAt);
      return age >= 0 && age <= 7 * 86400000;
    }, "Outside the seven day window")
    .safeParse(input);
}
export async function hashIdentity(value: string, salt: string, kind: "player" | "opponent") {
  if (salt.length < 32) throw new Error("Use a random installation salt");
  const data = new TextEncoder().encode(JSON.stringify([kind, salt, value]));
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}
type Row = Record<string, unknown>;
const row = (v: unknown): Row => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {});
const list = (v: unknown): unknown[] =>
  Array.isArray(v) ? v : Array.isArray(row(v).$values) ? (row(v).$values as unknown[]) : [];
const ids = (v: unknown) =>
  list(v).flatMap((x) => {
    const id = card.safeParse(typeof x === "string" ? x : row(x).CardDefId);
    return id.success ? [id.data] : [];
  });
function state(value: unknown) {
  try {
    const r = row(typeof value === "string" ? JSON.parse(value) : value);
    return row(r.ServerState ?? r.State ?? r);
  } catch {
    return {};
  }
}
export type StateFiles = Partial<
  Record<"GameState.json" | "CollectionState.json" | "AnalyticState.json" | "ShopClientState.json", unknown>
>;
export async function parseState(files: StateFiles, salt: string) {
  const g = state(files["GameState.json"]),
    c = state(files["CollectionState.json"]),
    a = state(files["AnalyticState.json"]);
  const snap = a.SnapId ?? a.SnapIdAlt ?? row(a.User).SnapId;
  const result = row(g.GameResult ?? g.LastGameResult ?? list(g.GameResults).at(-1));
  const players = list(result.GameResultAccountItems).map(row);
  const me = players.find((p) => p.AccountId != null && p.AccountId === a.AccountId) ?? result;
  const other = players.find((p) => p !== me && me !== result);
  const opponent = g.OpponentName ?? other?.Name ?? result.OpponentName;
  const playerCards = ids(g.PlayerCards ?? row(me.Deck).Cards ?? me.Cards ?? row(g.EventDeck).Cards);
  const remaining = [...playerCards];
  for (const id of ids(g.DrawnCards)) {
    const i = remaining.indexOf(id);
    if (i >= 0) remaining.splice(i, 1);
  }
  const opponentRevealed = ids(g.OpponentRevealed ?? other?.RevealedCards);
  const isBot = (g.IsBot ?? other?.IsBot ?? result.IsBot) === true;
  const candidate = {
    schemaVersion,
    mode: result.Mode,
    playedAt: result.PlayedAt,
    won: me.Won,
    cubesDelta: me.CubesDelta,
    isBot,
    playerCards,
    opponentRevealed,
    turnsPlayed: result.TurnsPlayed,
    snappedTurn: me.SnappedTurn ?? null,
    ...(typeof opponent === "string" ? { opponentHash: await hashIdentity(opponent, salt, "opponent") } : {}),
    ...(typeof snap === "string" ? { snapIdHash: await hashIdentity(snap, salt, "player") } : {}),
  };
  const match = matchSchema.safeParse(candidate);
  const saved = list(c.Decks)
    .map((d) => ids(row(d).Cards))
    .filter((deck) => deck.length);
  const event = ids(row(g.EventDeck).Cards);
  return {
    owned: [...new Set(ids(c.Cards ?? row(c.Collection).Cards))],
    decks: event.length ? [...saved, event] : saved,
    remaining,
    opponentRevealed,
    discarded: ids(g.DiscardedCards).length,
    destroyed: ids(g.DestroyedCards).length,
    botHint: isBot || (typeof opponent === "string" && /^bot[-_ ]?\d+$/i.test(opponent)),
    match: match.success ? match.data : null,
  };
}
export type Snapshot = Awaited<ReturnType<typeof parseState>>;
export async function upload(
  snapshot: Snapshot,
  options: {
    optIn: boolean;
    token: string;
    kind: "matches" | "collection";
    onAccepted?: (receipt: { catalogPending: boolean }) => void;
  },
  send: typeof fetch = fetch,
) {
  if (!options.optIn || !options.token.trim()) return false;
  const payload =
    options.kind === "matches"
      ? validateUpload(snapshot.match)
      : collectionSchema.safeParse({ schemaVersion, owned: snapshot.owned });
  if (!payload.success || (options.kind === "collection" && !snapshot.owned.length))
    throw new Error("Incomplete or unsupported data. Nothing sent.");
  const response = await send(`https://api.opensnaptracker.com/v1/ingest/${options.kind}`, {
    method: "POST",
    redirect: "error",
    headers: { Authorization: `Bearer ${options.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload.data),
  });
  if (!response.ok) throw new Error(`Upload failed (${response.status})`);
  if (options.onAccepted) {
    const receipt = row(await response.json().catch(() => null));
    options.onAccepted({ catalogPending: receipt.catalog_pending === true });
  }
  return true;
}
