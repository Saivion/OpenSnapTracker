# @opensnaptracker/tracker-core

Read local state and validate version 1 payloads. Use a random per-install salt and explicit consent.

```tsx
import { parseState } from "@opensnaptracker/tracker-core";
parseState(files, salt);
```

The parser canonicalizes historical IDs and preserves well-formed IDs from newer game releases. Before aggregating results, check `unknownMatchIds(match)` and set aside any match with unresolved IDs. For collections use `unknownCollectionIds(collection)`. These checks flag cards ineligible for player decks while allowing known generated cards in turn events and opponent reveals.

Pass `onAccepted` in the upload options to read the server's `catalogPending` flag. The callback receives `true` in that field only if the server explicitly reports pending review. Uploads still require opt-in and a token.

[Documentation](https://docs.opensnaptracker.com) · MIT

OpenSnapTracker is an unofficial, fan-made project. It is not affiliated with, endorsed by, or sponsored by Second Dinner, Nuverse or Marvel. Marvel Snap and all related names, characters and artwork are trademarks and copyrights of their respective owners.
