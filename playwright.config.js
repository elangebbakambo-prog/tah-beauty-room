// Tests automatiques : un petit serveur sert le site, puis Chromium utilise l'appli
// comme sur un téléphone, en mode démo. Lancer : npm test
const { defineConfig, devices } = require("@playwright/test");

const PORT = 8125;
module.exports = defineConfig({
  testDir: "tests",
  timeout: 30000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["Pixel 7"],
    timezoneId: "Europe/Paris",
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: process.env.CHROME ? { executablePath: process.env.CHROME } : {}
  },
  projects: [{ name: "telephone", use: { browserName: "chromium" } }],
  webServer: { command: `node tests/serveur.js ${PORT}`, port: PORT, reuseExistingServer: !process.env.CI }
});
