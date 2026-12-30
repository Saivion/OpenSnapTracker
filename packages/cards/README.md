# @opensnaptracker/cards

Factual lookup and versioned JSON.

```tsx
import { searchCards } from "@opensnaptracker/cards";
searchCards("Yondu");
```

Use `canonicalCardId` before storing or comparing IDs. Legacy `MisterSinister` resolves to `MrSinister`. Unknown IDs pass through unchanged and the public URL still uses `mister-sinister`. Use `isKnownCardId` for game event IDs and `isCollectibleCardId` for starting decks.

[Documentation](https://docs.opensnaptracker.com) · MIT

OpenSnapTracker is an unofficial, fan-made project. It is not affiliated with, endorsed by, or sponsored by Second Dinner, Nuverse or Marvel. Marvel Snap and all related names, characters and artwork are trademarks and copyrights of their respective owners.
