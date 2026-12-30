import { type Card, cards, getCard, searchCards } from "@opensnaptracker/cards";
import { clipboard, decodeDeck, type Format } from "@opensnaptracker/deckcode";
import { useState } from "react";
export const disclaimer =
  "OpenSnapTracker is an unofficial, fan-made project. It is not affiliated with, endorsed by, or sponsored by Second Dinner, Nuverse or Marvel. Marvel Snap and all related names, characters and artwork are trademarks and copyrights of their respective owners.";
export function Brand() {
  return (
    <span className="brand">
      <svg aria-hidden="true" width="29" height="29" viewBox="0 0 128 128">
        <rect width="128" height="128" rx="29" fill="#c0fc60" />
        <path
          fill="#131611"
          fillRule="evenodd"
          d="M17 46 65 19l46 26v38l-46 26-48-26zm17 9v19l23 13V68zm39 13v19l22-13V55zm-31-22 23 13 22-13-22-13z"
        />
      </svg>
      OpenSnapTracker
    </span>
  );
}
type Art =
  | { mode: "typographic" }
  | { mode: "local_cache"; desktop: true; optIn: boolean; file: File }
  | { mode: "r2_licensed"; licensed: true; url: string };
export function ArtResolver({ art }: { art?: Art }) {
  if (
    art?.mode === "local_cache" &&
    art.desktop &&
    art.optIn &&
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in window
  )
    return <LocalArt file={art.file} />;
  if (
    art?.mode === "r2_licensed" &&
    art.licensed &&
    /^https:\/\/art\.opensnaptracker\.com\/[a-zA-Z0-9_-]+\.webp$/.test(art.url)
  )
    return <img alt="" src={art.url} />;
  return null;
}

import { useEffect } from "react";

function LocalArt({ file }: { file: File }) {
  const [url, set] = useState("");
  useEffect(() => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return;
    const src = URL.createObjectURL(file);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return url ? <img alt="" src={url} /> : null;
}
export function CardFrame({ card, art }: { card: Card; art?: Art }) {
  return (
    <span className="frame" data-series={card.series ?? 0}>
      <span className="numbers">
        <b role="img" aria-label={`Cost ${card.cost}`}>
          {card.cost}
        </b>
        <b role="img" aria-label={`Power ${card.power}`}>
          {card.power}
        </b>
      </span>
      <ArtResolver art={art} />
      <strong>{card.name}</strong>
      <span>{card.abilityText}</span>
      <small>{card.abilities.join(" / ")}</small>
    </span>
  );
}
export function Filters({
  query,
  cost,
  onQuery,
  onCost,
}: {
  query: string;
  cost: string;
  onQuery: (v: string) => void;
  onCost: (v: string) => void;
}) {
  return (
    <div className="filters">
      <input
        aria-label="Search cards"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        placeholder="Search cards or abilities"
      />
      <select aria-label="Energy cost" value={cost} onChange={(e) => onCost(e.target.value)}>
        <option value="">All costs</option>
        {[...new Set(cards.map((c) => c.cost))].map((n) => (
          <option key={n} value={n}>
            {n} energy
          </option>
        ))}
      </select>
    </div>
  );
}
export function DeckCodeInput({ onImport }: { onImport: (ids: string[], format: Format) => void }) {
  const [text, set] = useState(""),
    [notice, report] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const result = decodeDeck(text);
        report(result.warnings.join(" "));
        if (result.valid) onImport(result.cards, result.format);
      }}
    >
      <div className="filters">
        <textarea
          aria-label="Deck code"
          placeholder="Paste a Marvel Snap deck code"
          rows={2}
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        <button type="submit">Import</button>
      </div>
      {notice && <p role="status">{notice}</p>}
    </form>
  );
}
export function DeckBuilder() {
  const [ids, set] = useState<string[]>([]),
    [q, query] = useState(""),
    [cost, select] = useState(""),
    [code, output] = useState(""),
    [message, say] = useState("");
  const [format, setFormat] = useState<Format>("json");
  function update(next: string[], kind: Format = format) {
    setFormat(kind);
    set(next);
    output("");
    say("");
  }
  const results = searchCards(q, { cost: cost ? Number(cost) : undefined });
  return (
    <div className="builder">
      <section>
        <Filters query={q} cost={cost} onQuery={query} onCost={select} />
        <div className="grid">
          {results.map((c) => (
            <button
              type="button"
              key={c.cardDefId}
              disabled={ids.includes(c.cardDefId) || ids.length === 12}
              onClick={() => update([...ids, c.cardDefId])}
            >
              <CardFrame card={c} />
            </button>
          ))}
        </div>
        {!results.length && <p>No matching cards. Try another cost or search term.</p>}
      </section>
      <aside>
        <div className="row">
          <h2>Deck · {ids.length}/12</h2>
          <button type="button" onClick={() => update([])}>
            Clear
          </button>
        </div>
        <DeckCodeInput onImport={update} />
        <ol>
          {ids.map((id) => (
            <li key={id}>
              <button type="button" onClick={() => update(ids.filter((v) => v !== id))}>
                {getCard(id)?.name ?? id}
                <span>×</span>
              </button>
            </li>
          ))}
        </ol>
        {ids.length === 0 && <p>Choose twelve cards or load an example.</p>}
        <div className="row">
          <button type="button" onClick={() => update(cards.slice(0, 12).map((c) => c.cardDefId))}>
            Example
          </button>
          <button
            className="accent"
            type="button"
            disabled={ids.length !== 12}
            onClick={async () => {
              const text = clipboard(ids, format);
              output(text);
              try {
                await navigator.clipboard.writeText(text);
                say("Copied");
              } catch {
                say("Select the code below to copy it.");
              }
            }}
          >
            Export deck
          </button>
        </div>
        {code && (
          <>
            <p role="status">{message}</p>
            <textarea readOnly aria-label="Exported deck" value={code} rows={5} />
          </>
        )}
      </aside>
    </div>
  );
}
