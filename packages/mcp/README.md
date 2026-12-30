# @opensnaptracker/mcp

Register 14 read-only tools or run `opensnaptracker-mcp` over stdio.

The local server runs 11 tools offline using the bundled catalog and deck codec.

- `search_cards`, `get_card`, `get_card_history` accept legacy card IDs. A lookup by slug also works for a single card or its history.
- `search_locations` searches names and effects. `get_location` accepts a location ID or slug.
- `list_patches` returns dated source links, optionally filtered by `kind` (`patch` or `ota`).
- `list_series` returns known series and counts. `search_variants` and `search_artists` report verified metadata only. An empty list can indicate missing credits.
- `decode_deck_code` and `encode_deck_code` handle copied lists and deck codes.

The other three tools (`get_meta_decks`, `recommend_decks_for_collection`, `get_matchups`) require the read API. Recommendations compare your collection locally.

All list results accept zero-based `offset` and `limit` (default 20, maximum 50). To retrieve the next page, increment the offset by the limit until a shorter page comes back.

```tsx
import { createServer } from "@opensnaptracker/mcp";
createServer();
```

[Documentation](https://docs.opensnaptracker.com) · MIT

OpenSnapTracker is an unofficial, fan-made project. It is not affiliated with, endorsed by, or sponsored by Second Dinner, Nuverse or Marvel. Marvel Snap and all related names, characters and artwork are trademarks and copyrights of their respective owners.
