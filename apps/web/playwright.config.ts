import { defineConfig, devices } from "@playwright/test";

const runningUrl = process.env.BIZSPOT_E2E_URL;
const defaultUrl = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL: runningUrl || defaultUrl,
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: runningUrl
    ? undefined
    : {
        command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
        url: defaultUrl,
        reuseExistingServer: !process.env.CI,
        timeout: 90_000,
      },
});
