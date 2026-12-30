# @opensnaptracker/deckcode

Parse and serialize twelve-card clipboard blocks. Check warnings before using unknown cards.

```tsx
import { decodeDeck } from "@opensnaptracker/deckcode";
decodeDeck(code);
```

The codec maps legacy IDs to their current spelling before checking for duplicates. Unknown IDs survive round trips. A compact abbreviation shared by multiple cards stays opaque on import. Use JSON to export cards whose compact abbreviations conflict.

[Documentation](https://docs.opensnaptracker.com) · MIT

OpenSnapTracker is an unofficial, fan-made project. It is not affiliated with, endorsed by, or sponsored by Second Dinner, Nuverse or Marvel. Marvel Snap and all related names, characters and artwork are trademarks and copyrights of their respective owners.
