import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';

// The reader as one file with nothing to install beside it (ADR-019), apart from the app's
// build, whose plugins and assets it has no use for.
export default defineConfig({
  publicDir: false,
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  ssr: { noExternal: true },
  build: {
    ssr: 'server/main.ts',
    outDir: 'dist-reader',
    target: 'node26',
    rolldownOptions: { output: { entryFileNames: 'reader.mjs', codeSplitting: false } },
  },
});
