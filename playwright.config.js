// Test end-to-end della versione web (dist/), servita in locale: nessuna richiesta esterna, solo dati fittizi.
// Uso: npm run build && npm run test:e2e
import { defineConfig, devices } from "@playwright/test";

const PORTA = 4173;

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORTA}`,
    locale: "it-IT",
    // spazio Actions limitato: niente video, traccia e foto solo quando un test fallisce
    video: "off",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "computer", use: { ...devices["Desktop Chrome"] } },
    { name: "telefono", use: { ...devices["Pixel 7"] } },
  ],
  webServer: { command: `node tests/e2e/servi.mjs dist ${PORTA}`, url: `http://localhost:${PORTA}/`, reuseExistingServer: !process.env.CI },
});
