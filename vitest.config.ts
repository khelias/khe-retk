import { defineConfig, defineProject } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { ASSET_REGISTRY, assetRegistryPlugin, familyRegistry, inventedRegistry } from './scripts/asset-registry.ts';
import { familyDir } from './scripts/family.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const family = familyDir();

/** The family's tests may be in another checkout, which has no `node_modules`: a package they
 *  import is looked for from here. */
const packagesFromHere = (dir: string): Plugin => ({
  name: 'khe-packages-from-here',
  enforce: 'pre',
  resolveId(id, importer) {
    if (!importer?.startsWith(dir) || /^[./\0]|^@(\/|code\/)|^node:/.test(id)) return undefined;
    return this.resolve(id, `${root}vitest.config.ts`, { skipSelf: true });
  },
});

const project = (name: string, atlas: string, registry: Parameters<typeof assetRegistryPlugin>[0], familyEnv: string) => ({
  plugins: [react(), assetRegistryPlugin(registry)],
  resolve: {
    alias: {
      // The atlas the tests read, ahead of '@', which would take it.
      '@/data/trips-document': atlas,
      '@/data/assets': ASSET_REGISTRY,
      '@code': root.replace(/\/$/, ''),
      '@': `${root}src`,
    },
  },
  define: { __SAVED_AT__: JSON.stringify('2026-12-07T12:20:00.000Z') },
  test: {
    name,
    environment: 'happy-dom',
    env: { FAMILY_DIR: familyEnv },
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: [`${root}tests/setup.ts`],
  },
});

// The code's tests never see the family's part, so they pass or fail alike with and without it.
export default defineConfig({
  test: {
    projects: [
      defineProject(project('code', `${root}tests/fixtures/atlas.ts`, inventedRegistry, '')),
      ...(family === undefined ? [] : [familyProject(family)]),
    ],
  },
});

function familyProject(dir: string) {
  const own = project('family', `${dir}/tests/atlas.ts`, () => familyRegistry(dir), dir);
  return defineProject({
    ...own,
    plugins: [packagesFromHere(dir), ...own.plugins],
    server: { fs: { allow: [root, dir] } },
    test: { ...own.test, dir },
  });
}
