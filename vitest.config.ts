import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["packages/**/*.test.ts"],
    coverage: { provider: "v8", include: ["packages/deckcode/dist/index.js"], thresholds: { 100: true } },
  },
});
