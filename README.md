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

This development preview ships a partial historical catalog of cards, locations, variants, credits, collection series and balance changes. The desktop tracker and the eleven local MCP tools read the bundled snapshot. New IDs are kept in match history and flagged until a reviewed update resolves them. Values track their cited change dates. Card IDs and series need review against a current install. Missing data is explicit. The deck codec preserves unknown IDs and reports warnings. JSON is the default export. Use the decoded format when re-encoding compact codes. Unrecognized compact identifiers remain opaque. The builder defaults to JSON and preserves the format of imported decks.

Read [sources](DATA_SOURCES.md), [contribution guidance](CONTRIBUTING.md) and [security notes](SECURITY.md). The [site](https://opensnaptracker.com), [docs](https://docs.opensnaptracker.com) and [npm scope](https://www.npmjs.com/org/opensnaptracker) are planned publication targets. Hosted data and paid services are outside this workspace. No data is fabricated if a service is unavailable.

## Catalog maintenance

The JSON in `packages/cards/src` is the source of truth. Lookups, builds and tests run without a game data feed. Run `pnpm catalog:check` for the current totals and integrity checks.

1. Run `pnpm catalog:monitor` to check recent dated balance and patch links on the official news page. The scheduled workflow runs every six hours on main. It opens or updates a draft checklist when the site changes. GitHub Actions needs permission to open pull requests. A zero-byte report means there are no new or revised entries among those checked. Only previously fingerprinted articles still listed on the news page can trigger revision alerts.
2. Review the original article. Write your own factual summaries in `.catalog/reviewed.json`. Use complete records in any of the `cards`, `locations`, `patches` and `variants` arrays, and an optional `aliases` object mapping old card IDs to current IDs. Use the corresponding source files as examples. Include the reviewed article digest in `notesSha256` and update [data sources](DATA_SOURCES.md).
3. Preview with `pnpm catalog:apply .catalog/reviewed.json`. Add `--write` to apply locally. Missing rows stay intact. The importer rejects unknown fields, duplicate IDs, stale changes, lost history, invalid links and broken references. A canonical ID migration needs an explicit source edit that preserves the public slug and adds the old ID to aliases.
4. Run `pnpm catalog:check`, `pnpm test:catalog`, `pnpm build`, `pnpm coverage` and `pnpm pack:all`. Submit reviewed changes with a changeset and DCO sign-off on a separate branch. Close the checklist after merge. Neither the monitor nor the importer publishes anything.

## Packages

- [@opensnaptracker/cards](https://www.npmjs.com/package/@opensnaptracker/cards) Factual lookup and versioned JSON.
- [@opensnaptracker/deckcode](https://www.npmjs.com/package/@opensnaptracker/deckcode) Parse and serialize twelve-card clipboard blocks. Check warnings before using unknown cards.
- [@opensnaptracker/meta-math](https://www.npmjs.com/package/@opensnaptracker/meta-math) Calculate observed rates, Wilson bounds and conservative rankings.
- [@opensnaptracker/tracker-core](https://www.npmjs.com/package/@opensnaptracker/tracker-core) Read local state and validate version 1 payloads. Use a random per-install salt and explicit consent.
- [@opensnaptracker/ui](https://www.npmjs.com/package/@opensnaptracker/ui) React 19 controls for typographic cards, filter inputs and decks. Styles are illustrated in the docs app.
- [@opensnaptracker/mcp](https://www.npmjs.com/package/@opensnaptracker/mcp) Register fourteen tools or run opensnaptracker-mcp over stdio. Remote tools require the hosted data contract.

## Desktop and MCP

Install [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) on Windows or macOS, then run `pnpm desktop`. The icon command generates platform assets locally from the original project mark. The watcher reads only the four supported files, tolerates missing JSON and uses a five-second fallback. This experimental parser supports the shapes in fixtures/state.json, including a subset of nested server state. Validate the mapping against an anonymized current client before using it for real stats. Match history stays in the local webview for up to 500 supported results. Opt-in uploads are manual and a token lasts one session. Signing and on-device testing are required before distribution.

For local MCP, run `node packages/mcp/dist/cli.js`. See the MCP page in the docs for client settings. Four tools run offline. Remote reads assume the proposed v1 endpoints and require a compatible service. Never place credentials in a project file.

## Release

Changesets tracks independent versions. The publishing, docs and desktop jobs require environment approval and explicit activation. Configure npm trusted publishing and signed platform credentials first. The desktop workflow creates a draft for review. Do not distribute unsigned builds.

OpenSnapTracker is an unofficial, fan-made project. It is not affiliated with, endorsed by, or sponsored by Second Dinner, Nuverse or Marvel. Marvel Snap and all related names, characters and artwork are trademarks and copyrights of their respective owners.
