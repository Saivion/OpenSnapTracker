import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://127.0.0.1:5173", launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
  webServer: {
    command: "pnpm --filter docs exec vite preview --port 5173 --host 127.0.0.1",
    url: "http://127.0.0.1:5173",
  },
});
