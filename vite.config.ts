import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { StoredTripsDocument } from '@/data/types';
import { demoHead, shareHead } from './src/data/share-head.ts';
import { photoKeyOf } from './src/data/photo-keys.ts';
import { DEMO_COVER_DIR, DEMO_PHOTOS, DEMO_PHOTO_DIR, demoPhotosSchema, type DemoPhotos } from './src/data/demo-photos.ts';
import { pickIds } from './src/data/photo-picks.ts';
import { themeHeadPlugin } from './src/lib/theme-head.ts';
import { themeStorageKey } from './src/lib/theme.ts';
import { consentHeadPlugin } from './src/lib/consent-head.ts';
import { installPlugin } from './install/plugin.ts';
import { ASSET_REGISTRY, assetRegistryPlugin, documentRegistry, familyRegistry, inventedRegistry } from './scripts/asset-registry.ts';
import { familyDir, familyPath } from './scripts/family.ts';

// The trip document the bundle is built against. Defaults to none, the atlas's, whose
// trips come from the reader; `scripts/share-data.ts` and `scripts/demo-data.ts` write filtered
// documents and point this at them. The alias entries have to come first -
// aliases resolve in order, and '@' would otherwise swallow the path.
const tripsData = process.env.TRIPS_DATA;
/** The trips a dev server or a browser test shows without a reader: `1` for the tests' invented
 *  atlas, `family` for the archive in the family's part. */
const atlasFixture = tripsData ? undefined : process.env.ATLAS_FIXTURE;
const family = familyDir();
/** The document in place of the atlas's empty one. */
const tripsDocument = atlasFixture === 'family' ? familyPath('tests/atlas.ts') : atlasFixture ? 'tests/fixtures/atlas.ts' : tripsData;
const isShareBuild = process.env.VITE_SHARE_BUILD === '1';
const isSharePlan = isShareBuild && process.env.VITE_SHARE_PLAN === '1';
const isDemoBuild = process.env.VITE_DEMO_BUILD === '1';
/** The `photos.json` that `scripts/share-photos.ts` writes for a plan share with photos. */
const sharePhotosFile = isSharePlan ? process.env.SHARE_PHOTOS : undefined;
const publicPhotos = isDemoBuild ? demoPhotos() : sharePhotosFile ? planSharePhotos(sharePhotosFile) : undefined;

const PUBLIC_PHOTO_URLS = 'virtual:khe-public-photos';

/** When the data in this build was last changed: the commit date of the family's part, or of
 *  `src/data/` without one, so a deploy that changes no trip leaves the bundle, and with it every
 *  phone's worker version, as it was. That holds for a full clone; a shallow one (the deploy's
 *  checkout today) dates it at the commit built, and a build with no git at all at the moment it ran. */
function savedAt(): string {
  try {
    const date = execFileSync('git', ['log', '-1', '--format=%cI', '--', '.'], {
      encoding: 'utf8',
      cwd: family ?? fileURLToPath(new URL('./src/data/', import.meta.url)),
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (date !== '') return date;
  } catch {
    // Not a git checkout.
  }
  return new Date().toISOString();
}

interface PublicPhotos {
  trips: DemoPhotos['trips'];
  /** By file name; a file without one fails the build. */
  credits?: DemoPhotos['files'];
  dir: string;
  /** Where the heroes' smaller copies are, by the same names. */
  coverDir?: string;
}

/** The demo's photos: `content/demo/photos.json` and its files, each with its credits. */
function demoPhotos(): PublicPhotos {
  const root = fileURLToPath(new URL('./', import.meta.url));
  const { trips, files } = demoPhotosSchema.parse(JSON.parse(readFileSync(resolve(root, DEMO_PHOTOS), 'utf8')));
  return { trips, credits: files, dir: resolve(root, DEMO_PHOTO_DIR), coverDir: resolve(root, DEMO_COVER_DIR) };
}

/** A plan share's photos: the family's own, so no credits. */
function planSharePhotos(file: string): PublicPhotos {
  const trips = demoPhotosSchema.shape.trips.parse(JSON.parse(readFileSync(file, 'utf8')));
  return { trips, dir: resolve(dirname(file), 'photos') };
}

/**
 * Stands in for `src/data/public-photo-urls.ts` in the demo and in a plan share
 * with photos: each trip's photos imported, so Vite hashes them into `assets/`,
 * and their credits. Generated rather than globbed, so neither the source paths
 * nor a file the picks do not name reach the bundle.
 */
function publicPhotosPlugin({ trips: picksByTrip, credits: creditOf, dir, coverDir }: PublicPhotos): Plugin {
  return {
    name: 'khe-public-photos',
    resolveId: (id) => (id === PUBLIC_PHOTO_URLS ? `\0${PUBLIC_PHOTO_URLS}` : undefined),
    load(id) {
      if (id !== `\0${PUBLIC_PHOTO_URLS}`) return undefined;
      const used = pickIds(Object.values(picksByTrip));
      const ref = (file: string) => `photo${String(used.indexOf(file))}`;
      const covers = coverDir ? new Set(Object.values(picksByTrip).flatMap(({ hero }) => hero ?? [])) : [];
      const trips = Object.entries(picksByTrip).map(([tripId, picks]) => {
        const days = Object.entries(picks.days).map(([date, files]) => `${JSON.stringify(date)}: [${files.map(ref).join(', ')}]`);
        const stops = Object.entries(picks.stops).map(([stop, file]) => `${JSON.stringify(stop)}: ${ref(file)}`);
        const credits = creditOf === undefined ? [] : pickIds([picks]).map((file) => {
          const credit = creditOf[file];
          if (credit === undefined) throw new Error(`no credits for photo ${file}`);
          return JSON.stringify(credit);
        });
        const hero = picks.hero ? `hero: ${ref(picks.hero)}, ${coverDir ? `cover: small${ref(picks.hero)}, ` : ''}` : '';
        return `${JSON.stringify(tripId)}: { ${hero}days: { ${days.join(', ')} }, stops: { ${stops.join(', ')} }, credits: [${credits.join(', ')}] }`;
      });
      return [
        ...used.map((file, index) => `import photo${String(index)} from ${JSON.stringify(resolve(dir, file))};`),
        ...[...covers].map((file) => `import small${ref(file)} from ${JSON.stringify(resolve(coverDir!, file))};`),
        `export const publicPhotos = { ${trips.join(', ')} };`,
      ].join('\n');
    },
  };
}

/** The demo's static head: the atlas's private title and description replaced
 *  and a link preview added, `noindex` left as it is. */
function demoHeadPlugin(): Plugin {
  return {
    name: 'khe-demo-head',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => {
        const head = demoHead();
        return rewriteHead(html, head.title, head.tags);
      },
    },
  };
}

/** A static head in Estonian, which the page defaults to and the one language
 *  a static file can carry: `title` (already escaped) replaces the atlas's, and
 *  `tags` replace its description. Function replacers, so a `$` in a title is
 *  not read as a pattern. */
function rewriteHead(html: string, title: string, tags: string): string {
  return html
    .replace(/<html lang="[^"]*">/, '<html lang="et">')
    .replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
    .replace(/\s*<meta name="description"[^>]*>/, '')
    .replace('</head>', () => `  ${tags}\n  </head>`);
}

/**
 * Writes the shared trip's title, summary and hero photo into the static
 * `index.html`, where link-preview scrapers look for them. Build-only: the dev
 * server has no bundle to find the hashed photo in.
 */
function shareHeadPlugin(dataPath: string): Plugin {
  return {
    name: 'khe-share-head',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const document = JSON.parse(readFileSync(dataPath, 'utf8')) as StoredTripsDocument;
        const trip = document.trips[0];
        if (trip === undefined) throw new Error(`${dataPath}: no trip to share`);

        // The family's own hero where the share has one, else the stock one, as the page's cover.
        const own = publicPhotos?.trips[trip.id]?.hero;
        const hero = own ?? trip.heroImageKey;
        let imageUrl: string | undefined;
        if (hero !== undefined) {
          const isHero = own === undefined
            ? (name: string) => /(^|\/)assets\/[^/]+$/.test(name) && photoKeyOf(name) === hero
            : (name: string) => name.endsWith(`/photos/${hero}`);
          const asset = Object.values(ctx.bundle ?? {}).find(
            (output) => output.type === 'asset' && output.originalFileNames.some(isHero),
          );
          if (asset === undefined) throw new Error(`share head: no bundled asset for photo ${hero}`);
          imageUrl = `${process.env.SHARE_SITE_URL ?? '/'}${asset.fileName}`;
        }

        const head = shareHead(trip, imageUrl);
        return rewriteHead(html, head.title, head.tags);
      },
    },
  };
}

export default defineConfig({
  define: { __SAVED_AT__: JSON.stringify(savedAt()) },
  // Playwright runs atlas, share, plan share and demo dev servers in parallel;
  // separate cache dirs keep Vite 8.4+'s command lock and dep optimizer from colliding.
  // E2E keeps them clear of a dev server started by hand, too.
  cacheDir: `node_modules/.vite${isSharePlan ? '-share-plan' : isShareBuild ? '-share' : isDemoBuild ? '-demo' : ''}${process.env.E2E ? '-e2e' : ''}`,
  plugins: [
    react(),
    tailwindcss(),
    themeHeadPlugin(themeStorageKey(isDemoBuild)),
    assetRegistryPlugin(() =>
      tripsData ? documentRegistry(tripsData, family && `${family}/assets`)
        : atlasFixture && atlasFixture !== 'family' ? inventedRegistry()
          : family ? familyRegistry(family) : {}),
    ...(isShareBuild && tripsData ? [shareHeadPlugin(tripsData)] : []),
    ...(isDemoBuild ? [demoHeadPlugin()] : []),
    ...(publicPhotos ? [publicPhotosPlugin(publicPhotos)] : []),
    ...(isShareBuild || isDemoBuild ? [consentHeadPlugin()] : []),
    ...(!tripsData && !isShareBuild && !isDemoBuild ? [installPlugin()] : []),
  ],
  resolve: {
    alias: [
      { find: /^@\/data\/assets$/, replacement: ASSET_REGISTRY },
      ...(tripsDocument ? [{ find: /^@\/data\/trips-document$/, replacement: resolve(tripsDocument) }] : []),
      ...(publicPhotos ? [{ find: /^@\/data\/public-photo-urls$/, replacement: PUBLIC_PHOTO_URLS }] : []),
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
    ],
  },
  // MapLibre's worker is an ES module; emit workers in the same format so its
  // internal `./maplibre-gl-shared.mjs` import survives bundling.
  worker: {
    format: 'es',
  },
  server: {
    host: '127.0.0.1',
    // The family's part may be in another checkout.
    fs: { allow: ['.', ...(family ? [family] : [])] },
    // TREK's trips on the dev server (ADR-019): a reader to ask, e.g.
    // `READER_URL=http://127.0.0.1:8080`. Without one the atlas shows its own trips.
    proxy: process.env.READER_URL ? { '/api': { target: process.env.READER_URL, changeOrigin: true } } : undefined,
  },
});
