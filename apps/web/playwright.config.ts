import { defineConfig, devices } from "@playwright/test";

const port = 3107;
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  use: { baseURL: `http://127.0.0.1:${port}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  webServer: {
    command: `pnpm build && pnpm start -p ${port}`,
    url: `http://127.0.0.1:${port}`,
    env: { RESUMITH_FAKE: "1" },
    timeout: 180_000,
  },
});
