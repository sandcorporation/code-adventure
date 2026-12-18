import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 15_000,
  webServer: { command: "npx vite --port 5199 --strictPort", port: 5199, reuseExistingServer: false },
  use: { baseURL: "http://localhost:5199" },
});
