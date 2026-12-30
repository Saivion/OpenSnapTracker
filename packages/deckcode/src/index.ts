import { cards as catalog, compactSchema, deckSchema } from "@opensnaptracker/cards";

const known = new Map(catalog.map((c) => [c.cardDefId, c]));
function abbreviation(id: string) {
  return id.slice(0, 1) + id.slice(1).replace(/[aeiou]/gi, "") + id.length.toString(16).toUpperCase();
}
const aliases = new Map(catalog.map((c) => [abbreviation(c.cardDefId), c.cardDefId]));
export type Format = "json" | "compact";
function result(cards: string[], format: Format) {
  const unknownCardDefIds = cards.filter((id) => !known.has(id));
  const warnings = unknownCardDefIds.length ? [`Unrecognized IDs: ${unknownCardDefIds.join(", ")}`] : [];
  const valid = new Set(cards).size === 12;
  if (!valid) warnings.push("Expected 12 different cards.");
  return { valid, cards, unknownCardDefIds, warnings, format };
}
export function decodeDeck(input: string) {
  if (input.length <= 65536)
    for (const raw of input.split(/\r?\n/)) {
      const line = raw.trim();
      if (!/^[a-zA-Z0-9+/]+={0,2}$/.test(line)) continue;
      try {
        const text = new TextDecoder("utf-8", { fatal: true }).decode(
          Uint8Array.from(atob(line), (c) => c.charCodeAt(0)),
        );
        if (text.startsWith("{")) {
          const deck = deckSchema.parse(JSON.parse(text));
          return result(
            deck.Cards.map((c) => c.CardDefId),
            "json",
          );
        }
        const parts = compactSchema.parse(text.split(","));
        return result(
          parts.map((id) => aliases.get(id) ?? id),
          "compact",
        );
      } catch {
        /* A clipboard can contain unrelated text. */
      }
    }
  return result([], "json");
}
export function encodeDeck(ids: string[], format: Format = "json") {
  const value = deckSchema.parse({ Cards: ids.map((CardDefId) => ({ CardDefId })) });
  if (new Set(ids).size !== 12) throw new Error("Duplicate card");
  const text =
    format === "compact"
      ? compactSchema.parse(ids.map((id) => (known.has(id) ? abbreviation(id) : id))).join(",")
      : JSON.stringify(value);
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}
export function clipboard(ids: string[], format: Format = "json") {
  const code = encodeDeck(ids, format);
  return [
    ...ids.map((id) => {
      const c = known.get(id);
      return c ? `# (${c.cost}) ${c.name}` : `# (?) ${id}`;
    }),
    "#",
    code,
    "#",
    "# Copy this deck into the deck editor in Marvel Snap.",
  ].join("\n");
}
