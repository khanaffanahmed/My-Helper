// `npm test` tests a local `wrangler dev`. `npm run test:live` tests a deployed app:
//   LIVE_URL=https://your-app.workers.dev npm run test:live
// SLOWMO=400 slows every step down, for watching with --headed.
import { defineConfig, devices } from '@playwright/test';

const slowMo = Number(process.env.SLOWMO) || 0;
// No default live address, so that a copy of this project never tests someone else's app by accident.
const baseURL = process.env.BASE_URL || process.env.LIVE_URL;
if (!baseURL) throw new Error('Set LIVE_URL to your own app address: LIVE_URL=https://… npm run test:live');
const local = new URL(baseURL).hostname === 'localhost';

// Locally, give each run its own pretend IP address so the per-IP limits do not carry over between runs.
const octet = () => Math.floor(Math.random() * 250) + 1;

export default defineConfig({
  testDir: 'tests',
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    launchOptions: { slowMo },
    ...(local && { extraHTTPHeaders: { 'CF-Connecting-IP': `10.${octet()}.${octet()}.${octet()}` } }),
  },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'] } },
    // WebKit refuses Secure cookies on http://localhost, so the iPhone profile needs the live https site.
    // Tests tagged @api only exercise the server, so running them once is enough.
    ...(local ? [] : [{ name: 'iphone', use: { ...devices['iPhone 13'] }, grepInvert: /@api/ }]),
  ],
  webServer: local ? { command: 'npm run dev', url: baseURL, reuseExistingServer: true, timeout: 120_000 } : undefined,
});
