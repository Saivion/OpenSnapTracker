import { getCard, isKnownCardId } from "@opensnaptracker/cards";
import {
  type Match,
  matchSchema,
  parseState,
  type Snapshot,
  type StateFiles,
  unknownCollectionIds,
  unknownMatchIds,
  upload,
} from "@opensnaptracker/tracker-core";
import { Brand, disclaimer } from "@opensnaptracker/ui";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

function installationSalt() {
  const fresh = crypto.randomUUID();
  try {
    const saved = localStorage.getItem("salt");
    if (saved && saved.length >= 32) return saved;
    localStorage.setItem("salt", fresh);
  } catch {
    // Keep the salt stable for this session when storage is unavailable.
  }
  return fresh;
}
const salt = installationSalt();
function readHistory(): Match[] | null {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem("matches") ?? "[]");
    if (!Array.isArray(rows)) return null;
    // Reconcile old card IDs without applying the seven-day upload window.
    return rows.slice(0, 500).flatMap((row) => {
      const match = matchSchema.safeParse(row);
      return match.success ? [match.data] : [];
    });
  } catch {
    return null;
  }
}
const savedHistory = readHistory();
function names(ids: string[]) {
  return (
    ids.map((id) => (isKnownCardId(id) ? getCard(id)?.name : `${id} (unrecognized)`)).join(" · ") ||
    "None yet"
  );
}
function PendingCards({ ids }: { ids: string[] }) {
  if (!ids.length) return null;
  return (
    <details>
      <summary>Awaiting catalog update ({ids.length})</summary>
      {ids.join(" · ")}
    </details>
  );
}
function App() {
  const [state, set] = useState<Snapshot>(),
    [status, report] = useState("Looking for your state folder…"),
    [optIn, consent] = useState(false),
    [token, key] = useState(""),
    [overlay, pin] = useState(false),
    [notice, say] = useState("");
  const [history, save] = useState<Match[]>(savedHistory ?? []);
  const [sessionOnly, setSessionOnly] = useState(savedHistory === null);
  useEffect(() => {
    if (history === savedHistory || savedHistory === null) return;
    try {
      localStorage.setItem("matches", JSON.stringify(history));
      setSessionOnly(false);
    } catch {
      setSessionOnly(true);
    }
  }, [history]);
  const watch = useCallback(async (pick: boolean) => {
    try {
      report(await invoke<string>("watch", { pick }));
    } catch (e) {
      report(String(e));
    }
  }, []);
  useEffect(() => {
    let last = 0;
    const stop = listen<StateFiles>("state-files", async (e) => {
      const current = ++last,
        s = await parseState(e.payload, salt);
      if (current !== last) return;
      set(s);
      const m = s.match;
      if (m) save((prev) => [m, ...prev.filter((x) => x.playedAt !== m.playedAt)].slice(0, 500));
    });
    stop.then(() => watch(false)).catch(() => report("Open in the desktop app to watch files."));
    return () => {
      stop.then(
        (fn) => fn(),
        () => {},
      );
    };
  }, [watch]);
  async function send(kind: "collection" | "matches") {
    if (!state) return;
    try {
      const sent = await upload(state, {
        optIn,
        token,
        kind,
        onAccepted: ({ catalogPending }) =>
          say(catalogPending ? "Received. Some card IDs are awaiting a catalog update." : "Sent."),
      });
      if (!sent) say("Enable uploads and enter a token first.");
    } catch (e) {
      say(String(e));
    }
  }
  async function toggle() {
    try {
      await invoke("overlay", { enabled: !overlay });
      pin(!overlay);
    } catch (e) {
      say(String(e));
    }
  }
  return (
    <main>
      <header>
        <Brand />
        <button type="button" onClick={toggle}>
          {overlay ? "Expand" : "Pin overlay"}
        </button>
      </header>
      {!overlay && (
        <div className="row">
          <p>{status}</p>
          <button type="button" onClick={() => watch(true)}>
            Choose folder
          </button>
        </div>
      )}
      <section>
        <small>Remaining · {state?.remaining.length ?? 0}</small>
        <h2>{names(state?.remaining ?? [])}</h2>
        <small>Opponent reveals {state?.botHint ? "· Possible bot" : ""}</small>
        <h2>{names(state?.opponentRevealed ?? [])}</h2>
        <p>
          {state?.discarded ?? 0} discarded · {state?.destroyed ?? 0} destroyed
        </p>
      </section>
      {!overlay && (
        <>
          <section>
            <small>Local collection</small>
            <h2>
              {state?.owned.length ?? 0} cards · {state?.decks.length ?? 0} decks
            </h2>
            {state && <PendingCards ids={unknownCollectionIds(state)} />}
            {state?.decks.map((deck) => (
              <p key={deck.join(",")}>{names(deck)}</p>
            ))}
            <details>
              <summary>Owned cards</summary>
              {names(state?.owned ?? [])}
            </details>
          </section>
          <section>
            <small>Match history · Last 500</small>
            {sessionOnly && (
              <p role="alert">Can’t save match history. New matches are kept for this session only.</p>
            )}
            {history.length === 0 && <p>No supported results recorded yet.</p>}
            {history.map((m) => (
              <div key={m.playedAt}>
                <p>
                  {new Date(m.playedAt).toLocaleString()} · {m.won ? "Win" : "Loss or tie"} · {m.cubesDelta}{" "}
                  cubes
                </p>
                <PendingCards ids={unknownMatchIds(m)} />
              </div>
            ))}
          </section>
          <section>
            <small>Private by default</small>
            <p>
              Uploads are manual. A match includes a salted hash of available player identifiers, cards, time
              and results. Collection sync sends card IDs only. Both include unrecognized card IDs. The hosted
              service is pending.
            </p>
            <label>
              <input
                type="checkbox"
                checked={optIn}
                onChange={(e) => {
                  consent(e.target.checked);
                  key("");
                  say("");
                }}
              />{" "}
              Allow uploads this session
            </label>
            {optIn && (
              <>
                <input
                  type="password"
                  autoComplete="off"
                  placeholder="Tracker token"
                  aria-label="Tracker token"
                  value={token}
                  onChange={(e) => key(e.target.value)}
                />
                <div className="row">
                  <button type="button" disabled={!token || !state?.match} onClick={() => send("matches")}>
                    Send match
                  </button>
                  <button
                    type="button"
                    disabled={!token || !state?.owned.length}
                    onClick={() => send("collection")}
                  >
                    Sync collection
                  </button>
                </div>
              </>
            )}
          </section>
          <p role="status">{notice}</p>
          <details>
            <summary>About OpenSnapTracker</summary>
            <p>{disclaimer}</p>
          </details>
        </>
      )}
    </main>
  );
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
