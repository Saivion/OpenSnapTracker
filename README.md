# OpenSnapTracker

Open, ad-free Marvel Snap stats, decks and tracking.

OpenSnapTracker is a free, open-source companion for Marvel Snap players with a card database, deck builder, transparent meta stats and a read-only desktop tracker.

## Local preview

Use Node 24 and pnpm 12.31.0. From this directory run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm lint
pnpm coverage
pnpm docs
```

Open http://localhost:5173 to search historical cards, import a clipboard block, export a deck, or explore the statistics calculator. For the browser suite, run `pnpm exec playwright install chromium` and `pnpm exec playwright test`. Run `pnpm pack:all` to verify the six package archives locally.

## Scope

This development preview ships 34 historical records, two locations and a patch timeline. Values track their cited change dates. Card IDs and series need review against a current install. Missing data is explicit. The deck codec preserves unknown IDs and reports warnings. JSON is the default export. Use the decoded format when re-encoding compact codes. Unrecognized compact identifiers remain opaque. The builder defaults to JSON and preserves the format of imported decks.

Read [sources](DATA_SOURCES.md), [contribution guidance](CONTRIBUTING.md) and [security notes](SECURITY.md). The [site](https://opensnaptracker.com), [docs](https://docs.opensnaptracker.com) and [npm scope](https://www.npmjs.com/org/opensnaptracker) are planned publication targets. Hosted data and paid services are outside this workspace. No data is fabricated if a service is unavailable.

## Packages

- [@opensnaptracker/cards](https://www.npmjs.com/package/@opensnaptracker/cards) Factual lookup and versioned JSON.
- [@opensnaptracker/deckcode](https://www.npmjs.com/package/@opensnaptracker/deckcode) Parse and serialize twelve-card clipboard blocks. Check warnings before using unknown cards.
- [@opensnaptracker/meta-math](https://www.npmjs.com/package/@opensnaptracker/meta-math) Calculate observed rates, Wilson bounds and conservative rankings.
- [@opensnaptracker/tracker-core](https://www.npmjs.com/package/@opensnaptracker/tracker-core) Read local state and validate version 1 payloads. Use a random per-install salt and explicit consent.
- [@opensnaptracker/ui](https://www.npmjs.com/package/@opensnaptracker/ui) React 19 controls for typographic cards, filter inputs and decks. Styles are illustrated in the docs app.
- [@opensnaptracker/mcp](https://www.npmjs.com/package/@opensnaptracker/mcp) Register seven tools or run opensnaptracker-mcp over stdio. Remote tools require the hosted data contract.

## Desktop and MCP

Install [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) on Windows or macOS, then run `pnpm desktop`. The icon command generates platform assets locally from the original project mark. The watcher reads only the four supported files, tolerates missing JSON and uses a five-second fallback. This experimental parser supports the shapes in fixtures/state.json, including a subset of nested server state. Validate the mapping against an anonymized current client before using it for real stats. Match history stays in the local webview for up to 500 supported results. Opt-in uploads are manual and a token lasts one session. Signing and on-device testing are required before distribution.

For local MCP, run `node packages/mcp/dist/cli.js`. See the MCP page in the docs for client settings. Four tools run offline. Remote reads assume the proposed v1 endpoints and require a compatible service. Never place credentials in a project file.

## Release

Changesets tracks independent versions. The publishing, docs and desktop jobs require environment approval and explicit activation. Configure npm trusted publishing and signed platform credentials first. The desktop workflow creates a draft for review. Do not distribute unsigned builds.

OpenSnapTracker is an unofficial, fan-made project. It is not affiliated with, endorsed by, or sponsored by Second Dinner, Nuverse or Marvel. Marvel Snap and all related names, characters and artwork are trademarks and copyrights of their respective owners.
