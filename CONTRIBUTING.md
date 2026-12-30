# Contributing

Use Node 24 and pnpm 12.31.0. Install with `pnpm install --frozen-lockfile`. Run `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm coverage` and the browser tests described in the README. Build dependencies before running individual package tests.

Run `pnpm changeset` for any published package change. Choose a minor increment for breaking changes before version 1. Sign each commit with `git commit -s` to certify the [Developer Certificate of Origin](https://developercertificate.org/). No CLA is required. Follow the [code of conduct](CODE_OF_CONDUCT.md).

For card changes, cite a Marvel Snap patch or balance note in DATA_SOURCES.md. Update the patch timeline and change history. Use your own summaries of facts. Leave unknown fields null. Include no art, extracted assets, third-party datasets, tracker code copied from another project, memory access or injection. Use synthetic or personally anonymized fixtures only. Keep commit messages free of long dash punctuation.
