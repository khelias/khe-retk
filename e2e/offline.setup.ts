import { execFileSync } from 'node:child_process';
import { test as setup } from '@playwright/test';

function build(outDir: string, ...options: string[]): void {
  const env: NodeJS.ProcessEnv = { ...process.env, TRIPS_TILE_CAP_BYTES: '3000', ATLAS_FIXTURE: '1' };
  delete env.TRIPS_DATA;
  delete env.VITE_SHARE_BUILD;
  delete env.VITE_DEMO_BUILD;
  // Vite through node: npx is a `.cmd` shim on Windows, which cannot be spawned without a shell.
  const vite = ['node_modules/vite/bin/vite.js', 'build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'warn', ...options];
  execFileSync(process.execPath, vite, { env, stdio: 'inherit' });
}

/** The atlas as it ships, with a tile cache small enough for a spec to fill, and the same build
 *  with the kill-switch on. */
setup('build the atlas', () => {
  setup.setTimeout(180_000);
  build('output/e2e/atlas');
  build('output/e2e/killed', '--config', 'e2e/kill-switch.vite.config.ts');
});
