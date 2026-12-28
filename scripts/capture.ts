/*
 * Visual regression sweep + the printable plan, in one pass.
 *
 * Shoots every combination the trip page has to survive - a trip of each kind, both
 * locales, both themes, 1440 / 1024 / 390, the retk views and the
 * look-back - and the atlas as full-page PNGs, trip days at both ends of the
 * width, then prints the main trip's plan to A4. The PDF is the deliverable that rides along in the car,
 * so it is regenerated from the same run that produces the screenshots and
 * cannot drift from what the page actually looks like.
 *
 * Needs a running dev server with the same trips, by the same variable: the tests' invented
 * ones, or with `family` in both places those of the family's part, named in its `capture.json`:
 *
 *   ATLAS_FIXTURE=1 npm run dev -- --port 5179
 *   ATLAS_FIXTURE=1 npm run capture -- output/pdf          # or any output directory
 *
 * `BASE_URL` overrides the server it shoots against, `ONLY=<regexp>` limits
 * the run to the shots it names, without the PDF. The page follows the
 * clock (a trip day reads from today, ADR-002), so every shot and the PDF are
 * taken at `CAPTURE_DATE`, by default before the main trip, and compare
 * across runs whatever day they run on. A shot that names its own `date` is
 * taken then, in its `timezoneId`: the trip-day shots. `SHARE_URL` (trailing `/`)
 * adds the look-back of a served share build.
 */
import { readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { themeStorageKey } from '../src/lib/theme';
import { familyPath } from './family';

/** The trips the shots are of, by id, and the clocks they are taken at. */
interface CaptureTrips {
  /** The trip with everything in it, printed too: its shots' prefix, a day, and its time zone. */
  main: { id: string; name: string; dayId: string; timezoneId: string };
  /** Past trips shot whole: at 1440 and 390, or at 1440 alone. */
  others: readonly { id: string; name: string; wideOnly?: true }[];
  /** A trip without days. */
  noDays: string;
  clocks: {
    /** Before the main trip: every shot without a clock of its own, and the PDF. */
    before: string;
    /** On a day of the trip, between two steps. */
    midDay: string;
    /** On a morning of the trip. */
    morning: string;
    after: string;
  };
  pdf: string;
}

const INVENTED: CaptureTrips = {
  main: { id: 'lapland-2026', name: 'lapland', dayId: 'd5-to-levi', timezoneId: 'Europe/Helsinki' },
  others: [{ id: 'baltikum-2026', name: 'baltics' }, { id: 'praha-2024', name: 'prague' }, { id: 'norra-2025', name: 'norway', wideOnly: true }],
  noDays: 'krakov-2019',
  clocks: { before: '2026-11-13T09:00:00Z', midDay: '2026-12-09T09:40:00Z', morning: '2026-12-11T06:00:00Z', after: '2026-12-20T09:00:00Z' },
  pdf: 'lapimaa-2026-reisiplaan.pdf',
};

const TRIPS: CaptureTrips = process.env.ATLAS_FIXTURE === 'family' ? (JSON.parse(readFileSync(familyPath('capture.json'), 'utf8')) as CaptureTrips) : INVENTED;
const { main, others, noDays, clocks, pdf } = TRIPS;

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5179';
const outDir = process.argv[2] ?? 'capture';
const pdfOnly = process.env.PDF_ONLY === '1';
const captureDate = new Date(process.env.CAPTURE_DATE ?? clocks.before);

interface Shot {
  name: string;
  path: string;
  width: number;
  height: number;
  theme?: 'light' | 'dark';
  /** The clock for this shot, in place of `CAPTURE_DATE`. */
  date?: string;
  timezoneId?: string;
  /** Shot against `SHARE_URL`, a served share build, in place of `BASE_URL`. */
  share?: boolean;
}

/** The shelf on a plain day: each width in both languages and themes. */
function shelfShots(): Shot[] {
  const sizes = [[390, 844], [820, 1180], [1440, 1000]] as const;
  return sizes.flatMap(([width, height]) =>
    (['et', 'en'] as const).flatMap((locale) =>
      (['light', 'dark'] as const).map((theme) => ({
        name: `shelf-${locale}-${theme}-${String(width)}`,
        path: `/?lang=${locale}`,
        width,
        height,
        theme,
        date: clocks.after,
      })),
    ),
  );
}

/** Mälestus, the look-back (ADR-015), after the main trip: that trip with its picked
 *  photos (served by a build after `npm run photos`), a trip without days, and a share
 *  site when `SHARE_URL` names one. */
function memoryShots(): Shot[] {
  const sizes = [[390, 844], [820, 1180], [1440, 1000]] as const;
  return sizes.flatMap(([width, height]) => [
    ...(['et', 'en'] as const).flatMap((locale) =>
      (['light', 'dark'] as const).map((theme) => ({
        name: `memory-${main.name}-${locale}-${theme}-${String(width)}`,
        path: `/${main.id}?lang=${locale}`,
        width,
        height,
        theme,
        date: clocks.after,
      })),
    ),
    { name: `memory-nodays-${String(width)}`, path: `/${noDays}?lang=et`, width, height, date: clocks.after },
    ...(process.env.SHARE_URL
      ? (['light', 'dark'] as const).map((theme) => ({ name: `memory-share-${theme}-${String(width)}`, path: '?lang=et', width, height, theme, date: clocks.after, share: true }))
      : []),
  ]);
}

const shots: Shot[] = [
  { name: `${main.name}-et-1440`, path: `/${main.id}?lang=et`, width: 1440, height: 1000 },
  { name: `${main.name}-et-1024`, path: `/${main.id}?lang=et`, width: 1024, height: 900 },
  { name: `${main.name}-et-390`, path: `/${main.id}?lang=et`, width: 390, height: 844 },
  { name: `${main.name}-en-1440`, path: `/${main.id}?lang=en`, width: 1440, height: 1000 },
  { name: `${main.name}-en-390`, path: `/${main.id}?lang=en`, width: 390, height: 844 },
  { name: `${main.name}-dark-1440`, path: `/${main.id}?lang=et`, width: 1440, height: 1000, theme: 'dark' },
  { name: `${main.name}-dark-390`, path: `/${main.id}?lang=et`, width: 390, height: 844, theme: 'dark' },
  ...others.flatMap(({ id, name, wideOnly }): Shot[] => [
    { name: wideOnly ? `${name}-1440` : `${name}-et-1440`, path: `/${id}?lang=et`, width: 1440, height: 1000 },
    ...(wideOnly ? [] : [{ name: `${name}-et-390`, path: `/${id}?lang=et`, width: 390, height: 844 }]),
  ]),
  // The retk views (ADR-015): a day, Kaart and Info, and the old roadbook.
  { name: `${main.name}-day-390`, path: `/${main.id}/paev/${main.dayId}?lang=et`, width: 390, height: 844 },
  { name: `${main.name}-day-en-390`, path: `/${main.id}/paev/${main.dayId}?lang=en`, width: 390, height: 844 },
  { name: `${main.name}-day-dark-390`, path: `/${main.id}/paev/${main.dayId}?lang=et`, width: 390, height: 844, theme: 'dark' },
  { name: `${main.name}-map-390`, path: `/${main.id}/kaart?lang=et`, width: 390, height: 844 },
  { name: `${main.name}-info-390`, path: `/${main.id}/info?lang=et`, width: 390, height: 844 },
  { name: `${main.name}-info-en-390`, path: `/${main.id}/info?lang=en`, width: 390, height: 844 },
  { name: `${main.name}-info-dark-390`, path: `/${main.id}/info?lang=et`, width: 390, height: 844, theme: 'dark' },
  { name: `${main.name}-info-1440`, path: `/${main.id}/info?lang=et`, width: 1440, height: 1000 },
  { name: `${main.name}-info-dark-1440`, path: `/${main.id}/info?lang=en`, width: 1440, height: 1000, theme: 'dark' },
  ...memoryShots(),
  // The shelf (ADR-016) on a plain day, at phone, tablet and computer width.
  ...shelfShots(),
  // With the clock in a trip: the trip under way on top.
  { name: 'shelf-live-390', path: '/?lang=et', width: 390, height: 844, date: clocks.midDay, timezoneId: main.timezoneId },
  { name: 'shelf-live-820', path: '/?lang=et', width: 820, height: 1180, date: clocks.midDay, timezoneId: main.timezoneId },
  { name: 'shelf-live-dark-1440', path: '/?lang=et', width: 1440, height: 1000, theme: 'dark', date: clocks.midDay, timezoneId: main.timezoneId },
  // A morning of the trip: the page reads from today (ADR-002).
  { name: `${main.name}-tripday-1440`, path: `/${main.id}?lang=et`, width: 1440, height: 1000, date: clocks.morning, timezoneId: main.timezoneId },
  { name: `${main.name}-tripday-390`, path: `/${main.id}?lang=et`, width: 390, height: 844, date: clocks.morning, timezoneId: main.timezoneId },
  // Mid-day on the trip: Täna the next step on its card.
  { name: `${main.name}-today-390`, path: `/${main.id}?lang=et`, width: 390, height: 844, date: clocks.midDay, timezoneId: main.timezoneId },
  { name: `${main.name}-today-en-dark-390`, path: `/${main.id}?lang=en`, width: 390, height: 844, theme: 'dark', date: clocks.midDay, timezoneId: main.timezoneId },
  { name: `${main.name}-today-map-390`, path: `/${main.id}/kaart?lang=et`, width: 390, height: 844, date: clocks.midDay, timezoneId: main.timezoneId },
  { name: `${main.name}-today-1440`, path: `/${main.id}?lang=et`, width: 1440, height: 1000, date: clocks.midDay, timezoneId: main.timezoneId },
];

const browser = await chromium.launch();
await mkdir(outDir, { recursive: true });

// `ONLY=<regexp>` shoots only the shots whose name it matches, and no PDF.
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : undefined;

for (const shot of pdfOnly ? [] : shots.filter((candidate) => !only || only.test(candidate.name))) {
  const context = await browser.newContext({
    viewport: { width: shot.width, height: shot.height },
    deviceScaleFactor: 1,
    timezoneId: shot.timezoneId,
  });
  await context.clock.setFixedTime(shot.date ? new Date(shot.date) : captureDate);
  const page = await context.newPage();
  if (shot.theme) {
    await page.addInitScript(({ key, theme }: { key: string; theme: string }) => {
      window.localStorage.setItem(key, theme);
    }, { key: themeStorageKey(false), theme: shot.theme });
  }
  // Not `networkidle`: the dev server's MapLibre worker counts as a request
  // that never finishes, so the fixed waits give the map its time instead.
  await page.goto(`${shot.share ? (process.env.SHARE_URL ?? '') : BASE}${shot.path}`, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  // Lodging thumbnails and picked photos are `loading="lazy"`, so walk the page once to bring
  // them in before the full-page shot; otherwise they capture as empty boxes.
  await page.evaluate(async () => {
    const step = window.innerHeight;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    window.scrollTo(0, 0);
    const lazy = [...document.querySelectorAll('img')];
    for (const img of lazy) img.loading = 'eager';
    await Promise.all(lazy.map((img) => img.decode().catch(() => undefined)));
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${outDir}/${shot.name}.png`, fullPage: true });
  await context.close();
  console.log(`shot ${shot.name}`);
}

if (only) {
  await browser.close();
  process.exit(0);
}

// A4 PDF of the main trip's plan, printed the way the car copy is. From a
// window under 1100px: there the map is as wide as the page and prints as
// wide as the sheet, where the wide layout's column prints smaller, centred.
const context = await browser.newContext({ viewport: { width: 1024, height: 1000 } });
await context.clock.setFixedTime(captureDate);
const page = await context.newPage();
await page.goto(`${BASE}/${main.id}?lang=et`, { waitUntil: 'load' });
await page.waitForTimeout(3000);
// The atlas's trip page mounts its plan for paper only while printing.
await page.emulateMedia({ media: 'print' });
await page.waitForTimeout(3000);
await page.pdf({
  path: `${outDir}/${pdf}`,
  format: 'A4',
  printBackground: true,
});
await context.close();
console.log('pdf');

await browser.close();
