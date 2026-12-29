import { defineConfig, devices } from '@playwright/test';

// The atlas runs every spec. The share and demo builds differ only in what the
// build flags fold away, so each gets its own dev server with its flag and runs
// the specs that check that difference (the header's rooms menu); a plan share is
// a share build with one more flag, and has its own spec. The installed
// app exists only in a production build, so its spec runs against one, built by
// e2e/offline.setup.ts and served the way the homelab's nginx serves it.
const OFFLINE_SPEC = /offline\.spec\.ts/;
// Large text on a share site's look-back and the demo's views, and the family
// header's rooms menu, which the atlas no longer draws (ADR-016).
const SHARE_SPECS = /(rooms|large-text)\.spec\.ts/;
// The demo's home is the shelf in the family frame, its trips the atlas's trip page.
const DEMO_SPECS = [SHARE_SPECS, /shelf\.spec\.ts/];
const PLAN_SPEC = /share-plan\.spec\.ts/;
const OFFLINE_PORT = 5193;
const MODES: { name: string; port: number; env: Record<string, string>; testMatch?: RegExp | RegExp[]; before?: string }[] = [
  // Every server but the demo's reads the tests' atlas (tests/fixtures/atlas.ts).
  { name: 'chromium', port: 5190, env: { ATLAS_FIXTURE: '1' } },
  { name: 'share', port: 5191, env: { VITE_SHARE_BUILD: '1', ATLAS_FIXTURE: '1' }, testMatch: SHARE_SPECS },
  { name: 'share-plan', port: 5194, env: { VITE_SHARE_BUILD: '1', VITE_SHARE_PLAN: '1', ATLAS_FIXTURE: '1' }, testMatch: PLAN_SPEC },
  // The demo server reads the demo's own document, as its build does.
  { name: 'demo', port: 5192, env: { VITE_DEMO_BUILD: '1', TRIPS_DATA: 'output/demo/trips.json' }, testMatch: DEMO_SPECS, before: 'npm run -s demo:data && ' },
];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    trace: 'on-first-retry',
    // No test asks the real forecast service; a test that wants a forecast routes its own.
    // Unhinted, since CI's Linux rounds each letter's width up, which no phone does.
    launchOptions: { args: ['--host-resolver-rules=MAP api.open-meteo.com ~NOTFOUND', '--font-render-hinting=none'] },
  },
  webServer: [
    ...MODES.map(({ port, env, before = '' }) => ({
      command: `${before}npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
      url: `http://127.0.0.1:${port}`,
      env: { ...env, E2E: '1' },
      // A server already on the port may be another worktree's, with other code.
      reuseExistingServer: false,
      stdout: 'ignore' as const,
      stderr: 'pipe' as const,
    })),
    {
      command: 'npx tsx --tsconfig tsconfig.app.json e2e/offline-server.ts',
      url: `http://127.0.0.1:${OFFLINE_PORT}/__e2e`,
      env: { PORT: String(OFFLINE_PORT) },
      reuseExistingServer: false,
      stdout: 'ignore' as const,
      stderr: 'pipe' as const,
    },
  ],
  projects: [
    ...MODES.map(({ name, port, testMatch }) => ({
      name,
      testIgnore: name === 'chromium' ? [OFFLINE_SPEC, SHARE_SPECS, PLAN_SPEC] : OFFLINE_SPEC,
      ...(testMatch && { testMatch }),
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${port}` },
    })),
    { name: 'offline-build', testMatch: /offline\.setup\.ts/ },
    {
      name: 'offline',
      dependencies: ['offline-build'],
      testMatch: OFFLINE_SPEC,
      use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${OFFLINE_PORT}` },
    },
  ],
});
