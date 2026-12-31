import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  timeout: 60000,
  use: {
    baseURL: process.env.TEST_DOCKER === "1" ? "http://127.0.0.1:8080" : "http://127.0.0.1:5173",
    channel: process.platform === "win32" ? "msedge" : undefined,
  },
});
