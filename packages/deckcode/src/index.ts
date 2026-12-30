import {
  aliases,
  canonicalCardId,
  cards as catalog,
  compactSchema,
  deckSchema,
} from "@opensnaptracker/cards";

const known = new Map(catalog.map((c) => [c.cardDefId, c]));
function abbreviation(id: string) {
  return id.slice(0, 1) + id.slice(1).replace(/[aeiou]/gi, "") + id.length.toString(16).toUpperCase();
}
const compactIds = new Map<string, string>();
for (const id of [...known.keys(), ...Object.keys(aliases)]) {
  const key = abbreviation(id);
  const target = canonicalCardId(id);
  // An ambiguous abbreviation must remain opaque rather than identifying the wrong card.
  const existing = compactIds.get(key);
  compactIds.set(key, existing && existing !== target ? key : target);
}
function compactId(id: string) {
  if (!known.has(id)) return id;
  const key = abbreviation(id);
  if (compactIds.get(key) !== id) throw new Error("Ambiguous compact card ID. Export as JSON.");
  return key;
}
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
          parts.map((id) => compactIds.get(id) ?? id),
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
  const canonical = value.Cards.map((c) => c.CardDefId);
  if (new Set(canonical).size !== 12) throw new Error("Duplicate card");
  const text =
    format === "compact" ? compactSchema.parse(canonical.map(compactId)).join(",") : JSON.stringify(value);
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}
export function clipboard(ids: string[], format: Format = "json") {
  const code = encodeDeck(ids, format);
  return [
    ...ids.map((id) => {
      const c = known.get(canonicalCardId(id));
      return c ? `# (${c.cost}) ${c.name}` : `# (?) ${id}`;
    }),
    "#",
    code,
    "#",
    "# Copy this deck into the deck editor in Marvel Snap.",
  ].join("\n");
}
