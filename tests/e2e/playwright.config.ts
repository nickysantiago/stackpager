import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  fullyParallel: true,
  workers: 4,
  reporter: "list",
  expect: { timeout: 8_000 },
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    viewport: { width: 1440, height: 900 },
    actionTimeout: 8_000,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "app", testIgnore: "dev-server.spec.ts" },
    {
      name: "dev server",
      testMatch: "dev-server.spec.ts",
      use: { baseURL: process.env.DEV_URL ?? "http://localhost:3000" },
    },
  ],
});
