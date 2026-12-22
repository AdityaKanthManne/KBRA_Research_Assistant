import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: ["research.spec.ts", "research-interface.spec.ts"],
  timeout: 30000,
  use: { baseURL: process.env.RESEARCH_TEST_URL ?? "http://127.0.0.1:3000" },
  workers: 1,
});
