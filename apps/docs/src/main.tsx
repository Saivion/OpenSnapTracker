import { cards, patches } from "@opensnaptracker/cards";
import { summarize } from "@opensnaptracker/meta-math";
import { Brand, CardFrame, DeckBuilder, disclaimer } from "@opensnaptracker/ui";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const sections = ["Overview", "Deck builder", "Statistics", "Desktop", "MCP", "Sources"];
const link = (s: string) => `#${s.toLowerCase().replace(" ", "-")}`;
const repo = "https://github.com/Saivion/opensnaptracker";
function Arrow() {
  return (
    <svg
      aria-hidden="true"
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
    >
      <path d="M3 13L13 3M3 3H13V13" />
    </svg>
  );
}
function Home() {
  return (
    <>
      <div className="hero">
        <div>
          <small>Developer guide &nbsp; / &nbsp; 01</small>
          <h1>OpenSnapTracker</h1>
          <p>Open, ad-free Marvel Snap stats, decks and tracking.</p>
          <div className="actions">
            <a className="accent" href="#deck-builder">
              Try the builder <Arrow />
            </a>
            <a href="#statistics">Explore the math</a>
          </div>
        </div>
        <div className="spread" aria-hidden="true">
          {["Yondu", "DevilDinosaur", "IronLad"].map((id) => (
            <CardFrame key={id} card={cards.find((c) => c.cardDefId === id) ?? cards[0]} />
          ))}
        </div>
      </div>
      <div className="row divider">
        <h2>Package reference</h2>
        <small>TypeScript · MIT</small>
      </div>
      <div className="reference">
        {[
          ["cards", "Search card facts, locations and patch history.", "Sources"],
          ["deckcode", "Read clipboard exports and encode a twelve-card deck.", "Deck builder"],
          ["meta-math", "Calculate Wilson intervals and rank small samples.", "Statistics"],
          ["tracker-core", "Parse local state and validate opt-in uploads.", "Desktop"],
          ["ui", "Build with typographic cards and deck controls.", "Deck builder"],
          ["mcp", "Connect a client to the local tools.", "MCP"],
        ].map(([name, info, page]) => (
          <a key={name} href={link(page)}>
            <code>
              <span>@opensnaptracker/</span>
              {name}
            </code>
            <span>{info}</span>
            <b>
              <Arrow />
            </b>
          </a>
        ))}
      </div>
      <article>
        <h2>Run from source</h2>
        <p>
          Use Node 24 and pnpm 12.31.0 in the workspace root. Run the package build first so all six libraries
          are available locally.
        </p>
        <pre>
          pnpm install --frozen-lockfile{"\n"}pnpm build{"\n"}pnpm test{"\n"}pnpm docs
        </pre>
      </article>
    </>
  );
}
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
function Stats() {
  const [n, total] = useState(100),
    [ratio, rate] = useState(58),
    [c, cubes] = useState(24);
  const wins = Math.round((n * ratio) / 100),
    s = summarize({ games: n, wins, cubesSum: c });
  return (
    <article>
      <small>Interactive example · Synthetic data</small>
      <h1>How rankings work</h1>
      <p>
        Move the sliders to see how the same observed win rate can mean different things at different sample
        sizes.
      </p>
      {(
        [
          ["Games", n, 10, 1000, total],
          ["Win percentage", ratio, 0, 100, rate],
          ["Net cubes", c, -80, 80, cubes],
        ] as const
      ).map(([label, x, min, max, change]) => (
        <label key={label}>
          {label} <b>{x}</b>
          <input type="range" min={min} max={max} value={x} onChange={(e) => change(+e.target.value)} />
        </label>
      ))}
      <div className="stats">
        <div>
          <small>
            {wins} wins / {n} games
          </small>
          <h2>{pct(wins / n)}</h2>
        </div>
        <div>
          <small>Wilson 95% interval</small>
          <h2>
            {pct(s.ci95?.low ?? 0)} to {pct(s.ci95?.high ?? 0)}
          </h2>
        </div>
        <div>
          <small>Cubes per game</small>
          <h2>{(c / n).toFixed(2)}</h2>
        </div>
      </div>
      <p>
        {s.isProvisional
          ? "Provisional. This sample is hidden from rankings."
          : "This sample meets the default threshold of 50 games."}{" "}
        We exclude suspected bots by default and always omit quarantined games.
      </p>
      <h2>Ranking adjustments</h2>
      <p>
        We add a prior of 400 average games. The adjusted cube rate is {s.shrunkCubeRate.toFixed(3)} and the
        adjusted win rate is {pct(s.shrunkWinRate)}. The numbers above stay unadjusted.
      </p>
      <pre>adjusted cubes = net cubes / (games + 400){"\n"}adjusted wins = (wins + 200) / (games + 400)</pre>
    </article>
  );
}
function Page({ section }: { section: string }) {
  switch (section) {
    case "Deck builder":
      return (
        <>
          <h1>Deck builder</h1>
          <p>
            Explore {cards.length} historical card records. Unknown IDs stay in imported decks. Card values
            may differ from live play.
          </p>
          <DeckBuilder />
        </>
      );
    case "Statistics":
      return <Stats />;
    case "Desktop":
      return (
        <article>
          <h1>Desktop tracker</h1>
          <p>
            Build locally with Rust and the Tauri v2 prerequisites. There are no signed installers in this
            preview.
          </p>
          <pre>pnpm build{"\n"}pnpm desktop</pre>
          <h2>Choose a folder</h2>
          <p>
            On Windows open the folder below. On macOS try the second path or use the picker. A missing
            individual file is fine.
          </p>
          <pre>
            {
              "%LOCALAPPDATA%Low\\Second Dinner\\SNAP\\Standalone\\States\\nvprod\n~/Library/Application Support/Second Dinner/SNAP/Standalone/States/nvprod"
            }
          </pre>
          <h2>What stays local</h2>
          <p>
            The tracker reads state changes and polls every five seconds as a fallback. Use the compact
            overlay to see remaining cards and reveals. The bot hint is a heuristic.
          </p>
          <p>
            Uploads start off. An explicit send requires a session token and a supported record. Opponent
            names and player IDs are salted and hashed locally. The hosted receiver is pending. Never share
            raw state files.
          </p>
        </article>
      );
    case "MCP":
      return (
        <article>
          <h1>Connect an MCP client</h1>
          <p>
            After building, use this entry in Claude Desktop or a Cursor MCP configuration. Replace the path
            with the absolute path on your computer. In VS Code use the same entry under servers in mcp.json
            with type set to stdio.
          </p>
          <pre>
            {JSON.stringify(
              {
                mcpServers: {
                  opensnaptracker: {
                    command: "node",
                    args: ["/absolute/path/opensnaptracker/packages/mcp/dist/cli.js"],
                  },
                },
              },
              null,
              2,
            )}
          </pre>
          <h2>Local tools</h2>
          <p>
            Eleven tools run offline. Use search_cards and get_card for bundled facts. Search location effects
            with search_locations and retrieve one with get_location. Use list_patches and get_card_history to
            trace changes to their sources.
          </p>
          <p>
            Use list_series, search_variants and search_artists for catalog metadata. Empty results can mean
            no verified credits are available. List tools accept offset and limit, with 20 results by default
            and at most 50 per call. Pass a clipboard block to decode_deck_code or twelve IDs to
            encode_deck_code.
          </p>
          <h2>Hosted data</h2>
          <p>
            get_meta_decks, get_matchups and recommend_decks_for_collection need the read API. These calls
            will report an error until it launches. Recommendations filter locally with up to two missing
            cards. Same-cost suggestions do not guarantee the same strategy.
          </p>
          <p>
            The planned public delay is seven days. Keep an optional live OST_API_KEY in your client’s secret
            store.
          </p>
        </article>
      );
    case "Sources":
      return (
        <article>
          <h1>Card data</h1>
          <p>
            This starter catalog summarizes individual balance changes. Use the linked Marvel Snap notes to
            verify the snapshot for a given card. Blank credits and series await verification.
          </p>
          {patches.map((p) => (
            <div key={p.patchId} className="source">
              <a href={p.notesUrl}>
                {p.releasedAt} · {p.kind.toUpperCase()} <Arrow />
              </a>
              <p>
                {cards
                  .filter((c) => c.lastChangedPatch === p.patchId)
                  .map((c) => c.name)
                  .join(", ") || "Patch timeline"}
              </p>
            </div>
          ))}
        </article>
      );
    default:
      return <Home />;
  }
}
function App() {
  const [hash, set] = useState(location.hash);
  useEffect(() => {
    const handle = () => {
      set(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", handle);
    return () => window.removeEventListener("hashchange", handle);
  }, []);
  const section = sections.find((s) => link(s) === hash) ?? sections[0];
  return (
    <>
      <header>
        <div className="row wrap">
          <a href="#overview">
            <Brand />
          </a>
          <div className="row">
            <small>Docs · 0.1</small>
            <a href={repo}>
              GitHub <Arrow />
            </a>
          </div>
        </div>
      </header>
      <nav className="wrap">
        {sections.map((s) => (
          <a key={s} aria-current={s === section ? "page" : undefined} href={link(s)}>
            {s}
          </a>
        ))}
      </nav>
      <main className="wrap">
        <Page section={section} />
      </main>
      <footer className="wrap">{disclaimer}</footer>
    </>
  );
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
