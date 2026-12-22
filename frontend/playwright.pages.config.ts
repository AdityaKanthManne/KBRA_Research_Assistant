import { defineConfig } from "@playwright/test";
const prefix = process.env.NEXT_PUBLIC_BASE_PATH ?? "/KBRA_Research_Assistant";
export default defineConfig({
  testDir: "./tests",
  testMatch: ["research-pages.spec.ts", "credit-transmission.spec.ts", "research-interface.spec.ts"],
  timeout: 30000,
  workers: 1,
  use: { baseURL: `http://127.0.0.1:4173${prefix}/` },
  webServer: {
    command: "npm run preview:pages",
    url: `http://127.0.0.1:4173${prefix}/`,
    reuseExistingServer: !process.env.CI,
  },
});
