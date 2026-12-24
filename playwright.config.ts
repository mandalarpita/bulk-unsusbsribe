import { defineConfig, devices } from "@playwright/test";

const server = (port: number, clientId: string) => ({
  command: "node scripts/dev.mjs start",
  url: `http://localhost:${port}`,
  env: { PORT: String(port), GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientId && "test-only-secret" },
});

// Run "npm run build" first. Uses the Chrome you already have installed.
export default defineConfig({
  testDir: "tests/e2e",
  // Each test has its own browser profile and fake Google.
  fullyParallel: true,
  use: { ...devices["Desktop Chrome"], channel: "chrome", baseURL: "http://localhost:3100" },
  projects: [
    { name: "light", use: { colorScheme: "light" } },
    { name: "dark mobile", use: { colorScheme: "dark", viewport: { width: 360, height: 740 } } },
  ],
  webServer: [server(3100, "test-only.apps.googleusercontent.com"), server(3101, "")],
});
