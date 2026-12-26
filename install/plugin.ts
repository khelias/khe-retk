import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as viteBuild, type HtmlTagDescriptor, type InlineConfig, type Plugin } from 'vite';
import { SCHEMA_VERSION } from '../src/data/schema-version.ts';
import { APP_NAME } from '../src/lib/app-name.ts';
import { PHOTO_CAP_BYTES } from './photo-cache.ts';
import { TILE_CAP_BYTES } from './tile-cache.ts';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ICON_FILES = ['icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'retk.svg'];
const WORKER_SOURCES = ['sw.ts', 'tile-cache.ts', 'photo-cache.ts', '../src/lib/offline.ts', '../src/data/photo-id.ts', '../src/data/trek/paths.ts'];

/** The plugin's name, for a build that swaps it for one with other options. */
export const INSTALL_PLUGIN = 'khe-trips-install';

const MANIFEST = {
  id: '/',
  name: APP_NAME,
  short_name: APP_NAME,
  description: 'Pere reisid aastate ja päevade kaupa.',
  lang: 'et',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  // The retk ground (ADR-015) of the atlas's own pages, as the theme-color metas below.
  theme_color: '#FBF6EF',
  background_color: '#FBF6EF',
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};

const IS_INSTALLED = `(matchMedia('(display-mode: standalone)').matches||navigator.standalone===true)`;

// The script from @khelias/ui/view takes a product's own path and rejects the root the atlas
// lives on, and in a browser the atlas keeps the family header (ADR-014 point 2).
const INSTALLED_VIEW = `if(${IS_INSTALLED})document.documentElement.setAttribute('data-khe-view','product')`;

// WebKit evicts an origin's storage when the device runs short unless its mode is persistent, and
// grants that on heuristics an installed app tends to meet. Asked once the worker is ready, only
// when it is not already so; a refusal is the browser's answer and costs nothing.
const PERSIST = `navigator.serviceWorker.ready.then(function(){var s=navigator.storage;if(s&&s.persist&&s.persisted)return s.persisted().then(function(p){if(!p)return s.persist()})}).catch(function(){})`;

// Only an installed app keeps the copy of every trip: a browser tab on the home route, which skips
// Access, must not. An installed app can stay open for days without a navigation, the browser's own
// moment to look for a new worker, so coming back to the app looks too.
const REGISTER = `if('serviceWorker'in navigator&&${IS_INSTALLED})addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').then(function(r){${PERSIST};document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')r.update().catch(function(){})})}).catch(function(){})})`;

// A page left open across two deploys asks for a lazy file no server or cache holds any more. The
// reload opens the current build; the minute's wait keeps a file that is really missing from looping.
const RELOAD_ON_MISSING_FILE = `addEventListener('vite:preloadError',function(){var k='trips-file-reload',t;try{t=Number(sessionStorage.getItem(k));sessionStorage.setItem(k,String(Date.now()))}catch(e){return}if(Date.now()-t>6e4)location.reload()})`;

const HEAD_TAGS: HtmlTagDescriptor[] = [
  { tag: 'link', attrs: { rel: 'manifest', href: '/manifest.webmanifest', crossorigin: 'use-credentials' }, injectTo: 'head' },
  { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/icons/icon-180.png' }, injectTo: 'head' },
  { tag: 'meta', attrs: { name: 'mobile-web-app-capable', content: 'yes' }, injectTo: 'head' },
  { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' }, injectTo: 'head' },
  { tag: 'meta', attrs: { name: 'apple-mobile-web-app-title', content: APP_NAME }, injectTo: 'head' },
  { tag: 'meta', attrs: { name: 'apple-mobile-web-app-status-bar-style', content: 'default' }, injectTo: 'head' },
];

/** A pattern that stops matching `index.html` fails the build instead of dropping the change. */
function replaced(html: string, pattern: string | RegExp, value: string): string {
  const next = html.replace(pattern, value);
  if (next === html) throw new Error(`install plugin: index.html no longer matches ${String(pattern)}`);
  return next;
}

/** Every file of the finished build, as site paths, sorted. */
function builtFiles(outDir: string): string[] {
  return readdirSync(outDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => `/${relative(outDir, resolve(entry.parentPath, entry.name)).split(sep).join('/')}`)
    .sort();
}

function workerBuild(outDir: string, entry: string, define: InlineConfig['define']): InlineConfig {
  return {
    configFile: false,
    logLevel: 'warn',
    define,
    build: {
      outDir,
      emptyOutDir: false,
      copyPublicDir: false,
      sourcemap: false,
      minify: true,
      lib: { entry: resolve(HERE, entry), formats: ['iife'], name: 'tripsWorker', fileName: () => 'sw.js' },
    },
  };
}

/** The worker's constants. Its own sources count towards the version, so a new worker never
 *  installs into the cache the running one answers from. */
function workerConstants(outDir: string): InlineConfig['define'] {
  const files = builtFiles(outDir).filter((path) => path !== '/sw.js');
  const tileCap = Number(process.env.TRIPS_TILE_CAP_BYTES ?? TILE_CAP_BYTES);
  const photoCap = Number(process.env.TRIPS_PHOTO_CAP_BYTES ?? PHOTO_CAP_BYTES);
  const hash = createHash('sha256').update(`${String(tileCap)} ${String(photoCap)}`);
  for (const source of WORKER_SOURCES) hash.update(readFileSync(resolve(HERE, source)));
  for (const path of files) {
    hash.update(path);
    hash.update(readFileSync(`${outDir}${path}`));
  }
  return {
    __SW_VERSION__: JSON.stringify(hash.digest('hex').slice(0, 12)),
    __SW_PRECACHE__: JSON.stringify(files.map((path) => (path === '/index.html' ? '/' : path))),
    __SW_TILE_CAP__: JSON.stringify(tileCap),
    __SW_PHOTO_CAP__: JSON.stringify(photoCap),
    __SW_SCHEMA__: JSON.stringify(SCHEMA_VERSION),
  };
}

/**
 * What makes the private atlas an installed app (estate ADR-041): the manifest, the icons, the
 * head tags, the worker's registration and `sw.js`. Only the atlas build uses this plugin, so
 * a share site or the demo never carries any of it, which `scripts/site-check.ts` checks.
 * `killSwitch` publishes `install/kill-switch.ts` as `sw.js` instead (AGENTS.md "Kill-switch").
 */
export function installPlugin({ killSwitch = false } = {}): Plugin {
  let outDir = '';
  return {
    name: INSTALL_PLUGIN,
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    transformIndexHtml: {
      order: 'post',
      handler: (html) => ({
        html: replaced(
          replaced(
            replaced(
              replaced(html, 'initial-scale=1.0"', 'initial-scale=1.0, viewport-fit=cover"'),
              /<link\s+rel="icon"[^>]*>/,
              '<link rel="icon" type="image/svg+xml" href="/icons/retk.svg" />',
            ),
            // The installed app's status bar over the retk ground, in both themes.
            'content="#f6f6f2" media="(prefers-color-scheme: light)"',
            'content="#FBF6EF" media="(prefers-color-scheme: light)"',
          ),
          'content="#0c0e0f" media="(prefers-color-scheme: dark)"',
          'content="#17120F" media="(prefers-color-scheme: dark)"',
        ),
        tags: [
          { tag: 'script', children: INSTALLED_VIEW, injectTo: 'head-prepend' },
          { tag: 'script', children: RELOAD_ON_MISSING_FILE, injectTo: 'head' },
          ...HEAD_TAGS,
          { tag: 'script', children: REGISTER, injectTo: 'body' },
        ],
      }),
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: `${JSON.stringify(MANIFEST, null, 2)}\n` });
      for (const file of ICON_FILES) {
        this.emitFile({ type: 'asset', fileName: `icons/${file}`, source: readFileSync(resolve(HERE, file)) });
      }
    },
    // From the files on disk, not the bundle: MapLibre's worker is written by a build of its own.
    async closeBundle(error) {
      if (error) return;
      await viteBuild(killSwitch ? workerBuild(outDir, 'kill-switch.ts', {}) : workerBuild(outDir, 'sw.ts', workerConstants(outDir)));
    },
  };
}
