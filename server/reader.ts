/*
 * The reader (ADR-019): the trips the overlay names, read from TREK at most once a minute
 * and only when asked, mapped, scrubbed and trimmed of home. It keeps the last good copy of
 * each on disk and serves that when TREK fails, never an empty document. It has no identity
 * of its own and writes nothing but its cache.
 */
import { join } from 'node:path';
import { z } from 'zod';
import { findHomeHits, isNearHome, type HomeTrim } from '../scripts/home-trim';
import { immichPreview } from '../scripts/immich';
import type { Get, Sleep } from '../scripts/weather';
import type { LeftOut } from '../src/data/papers';
import { photoKeys } from '../src/data/photo-keys';
import { SCHEMA_VERSION, storedTripSchema } from '../src/data/schema';
import { shareBlockedReason } from '../src/data/share';
import type { TrekDocument } from '../src/data/trek/document';
import { fromTrek, statusOf } from '../src/data/trek/map';
import { overlaySchema, type Overlay, type OverlayTrip } from '../src/data/trek/overlay';
import { IMMICH_PREFIX, isTrekPicture, sharePicture, TREK_KEY_PREFIX } from '../src/data/trek/paths';
import { planPage } from '../src/data/trek/share';
import {
  trekCollabLinksSchema, trekDaysSchema, trekJournalLinkSchema, trekJournalSchema, trekReadSchema, type TrekJournalEntry, type TrekRead,
} from '../src/data/trek/read';
import type { StoredTrip } from '../src/data/types';
import { localIsoDate } from '../src/lib/trip-helpers';
import { generator } from './generate';
import { readJson, writeJson } from './store';
import { trekClient, type TrekConfig } from './trek';

const READ_EVERY_MS = 60_000;
/** How long a request waits for TREK when there is a copy to serve instead. */
const WAIT_MS = 2_000;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const IMAGE_TYPE = /^image\/(jpeg|png|webp|gif|avif)\b/;

export interface ReaderConfig {
  overlayFile: string;
  cacheDir: string;
  home: HomeTrim;
  trek: TrekConfig;
  immich?: { url: string; key: string };
  waitMs?: number;
}

export interface ReaderDeps {
  get: Get;
  sleep: Sleep;
  now: () => number;
  log: (message: string) => void;
}

export interface Image {
  type: string;
  body: Uint8Array;
}

interface Good {
  trek: number;
  readAt: string;
  trip: StoredTrip;
}

const goodCache = z.object({
  version: z.literal(SCHEMA_VERSION),
  trips: z.array(z.object({ trek: z.number(), readAt: z.iso.datetime(), trip: z.unknown() })),
});

/** What to say of an error: never a value it read. */
const reason = (error: unknown): string =>
  error instanceof z.ZodError
    ? error.issues.slice(0, 5).map((issue) => `${issue.path.join('.')} ${issue.code}`).join(', ')
    : error instanceof Error ? error.message : 'failed';

export function createReader(config: ReaderConfig, deps: ReaderDeps) {
  const { get, now, log } = deps;
  const trek = trekClient(config.trek, get, now);
  const generate = generator({ cacheDir: config.cacheDir, home: config.home, ...deps });
  const goodFile = join(config.cacheDir, 'trips.json');
  const good = new Map<string, Good>();
  let overlay: Overlay | undefined;
  let lastRead = -Infinity;
  let reading: Promise<void> | undefined;
  /** What each share last left out for papers, so a page opened again does not say it again. */
  const papersSaid = new Map<string, string>();

  /** A count of what was left out, never its words. */
  function sayPapers(id: string, left: LeftOut): void {
    const parts = Object.entries(left).map(([kind, count]) => `${String(count)} ${kind}`);
    const line = parts.length > 0 ? `share ${id}: left out ${parts.join(' and ')} for their words about papers` : '';
    if (line && papersSaid.get(id) !== line) log(line);
    papersSaid.set(id, line);
  }

  /** In the process's time zone, which the container sets to the family's. */
  const today = (): string => localIsoDate(new Date(now()));

  /** The trip as the app will take it, with nothing at home, or a throw. */
  function checked(trip: unknown): StoredTrip {
    const parsed = storedTripSchema.parse(trip);
    const hits = findHomeHits({ trips: [parsed] }, config.home);
    if (hits.length > 0) throw new Error(`at home: ${hits.join('; ')}`);
    return parsed;
  }

  async function readOverlay(): Promise<void> {
    const parsed = overlaySchema.safeParse(await readJson(config.overlayFile));
    if (parsed.success) overlay = parsed.data;
    else log(`overlay: ${reason(parsed.error)}`);
  }

  const loaded = (async () => {
    await readOverlay();
    const saved = goodCache.safeParse(await readJson(goodFile));
    for (const entry of saved.data?.trips ?? []) {
      try {
        const trip = checked(entry.trip);
        good.set(trip.id, { trek: entry.trek, readAt: entry.readAt, trip });
      } catch (error) {
        log(`cache: ${reason(error)}`);
      }
    }
    await generate.loaded;
  })();

  /** The trip's journal, or `undefined` when TREK would not give it: the trip is read all
   *  the same, with the journal it last had. */
  async function readJournal(entry: OverlayTrip): Promise<TrekJournalEntry[] | undefined> {
    try {
      const { link } = trekJournalLinkSchema.parse(await trek.call('get_trip_journal', { tripId: entry.trek }));
      if (!link) return [];
      return trekJournalSchema.parse(await trek.call('list_journey_entries', { journeyId: link.journey_id })).entries;
    } catch (error) {
      log(`journal ${entry.id}: ${reason(error)}`);
      return undefined;
    }
  }

  /** What the summary leaves out, each read apart so one refusal costs only itself: the days' own
   *  descriptions and Collab's links. A read that fails gives what the trip last had. */
  const extras = new Map<number, Pick<TrekRead, 'dayDescriptions' | 'collab_links'>>();
  let loggedNoCollab = false;

  async function readExtras(entry: OverlayTrip): Promise<Pick<TrekRead, 'dayDescriptions' | 'collab_links'>> {
    const kept = extras.get(entry.trek);
    let dayDescriptions = kept?.dayDescriptions ?? {};
    let links = kept?.collab_links ?? [];
    try {
      const days = trekDaysSchema.parse(await trek.resource(`trek://trips/${String(entry.trek)}/days`));
      dayDescriptions = Object.fromEntries(days.flatMap((day) => (day.notes?.trim() ? [[String(day.id), day.notes]] : [])));
    } catch (error) {
      log(`days ${entry.id}: ${reason(error)}`);
    }
    try {
      if (await trek.canCollab()) {
        links = trekCollabLinksSchema.parse(await trek.call('list_collab_links', { tripId: entry.trek })).links;
      } else if (!loggedNoCollab) {
        loggedNoCollab = true;
        log('collab: the client holds no collab:read');
      }
    } catch (error) {
      log(`collab ${entry.id}: ${reason(error)}`);
    }
    const read = { dayDescriptions, collab_links: links };
    extras.set(entry.trek, read);
    return read;
  }

  async function readTrip(entry: OverlayTrip): Promise<void> {
    try {
      const read = trekReadSchema.parse(await trek.call('get_trip_summary', { tripId: entry.trek }));
      const journal = await readJournal(entry);
      const more = await readExtras(entry);
      const mapped = fromTrek({ ...read, ...more, journal: journal ?? [] }, entry, today(), (lat, lng) => isNearHome([lat, lng], config.home));
      const kept = good.get(entry.id);
      if (!journal) mapped.journal = kept?.trek === entry.trek ? kept.trip.journal : undefined;
      good.set(entry.id, { trek: entry.trek, readAt: new Date(now()).toISOString(), trip: checked(mapped) });
    } catch (error) {
      log(`trip ${entry.id}: ${reason(error)}`);
    }
  }

  async function readAll(): Promise<void> {
    await readOverlay();
    if (!overlay) return;
    // A trip the overlay no longer names leaves the copy too.
    for (const [id, kept] of good) {
      if (!overlay.trips.some((entry) => entry.id === id && entry.trek === kept.trek)) good.delete(id);
    }
    await Promise.all(overlay.trips.map(readTrip));
    try {
      await writeJson(goodFile, { version: SCHEMA_VERSION, trips: [...good.values()] });
    } catch (error) {
      log(`cache: ${reason(error)}`);
    }
  }

  function refresh(): Promise<void> {
    if (reading) return reading;
    if (now() - lastRead < READ_EVERY_MS) return Promise.resolve();
    lastRead = now();
    reading = readAll().finally(() => { reading = undefined; });
    return reading;
  }

  /** The read, but no longer than `WAIT_MS` when there is a copy to serve meanwhile. */
  function soon(read: Promise<void>): Promise<unknown> {
    if (good.size === 0) return read;
    return Promise.race([read, new Promise((done) => { setTimeout(done, config.waitMs ?? WAIT_MS).unref(); })]);
  }

  /** `only` narrows what may be shown to those trips' pictures. */
  async function serveImage(path: string, only?: readonly StoredTrip[]): Promise<Image | undefined> {
    await loaded;
    if (!isTrekPicture(path)) return undefined;
    const asset = path.startsWith(IMMICH_PREFIX) ? path.slice(IMMICH_PREFIX.length) : '';
    // Only what a trip shows.
    const shown = photoKeys({ schemaVersion: SCHEMA_VERSION, trips: only ?? [...good.values()].map((kept) => kept.trip) });
    if (!shown.has(path)) return undefined;
    let response: Response;
    if (asset) {
      if (!config.immich) return undefined;
      response = await immichPreview(config.immich.url, asset, config.immich.key, get, 30_000);
    } else {
      response = await trek.file(path.slice(TREK_KEY_PREFIX.length));
    }
    const type = response.headers.get('content-type') ?? '';
    const length = Number(response.headers.get('content-length') ?? 0);
    if (!response.ok || !IMAGE_TYPE.test(type) || length > MAX_IMAGE_BYTES) {
      await response.body?.cancel();
      return undefined;
    }
    const body = new Uint8Array(await response.arrayBuffer());
    return body.byteLength > MAX_IMAGE_BYTES ? undefined : { type, body };
  }

  /** The overlay entry and the trip of a plan share on this slug, from a read no older than the
   *  reader's own interval, so a share withdrawn stops answering with it. */
  async function planShare(slug: string): Promise<{ entry: OverlayTrip; kept: Good } | undefined> {
    await loaded;
    await soon(refresh());
    const entry = overlay?.trips.find((one) => one.share?.plan && one.share.slug === slug);
    const kept = entry && good.get(entry.id);
    if (!entry || !kept || shareBlockedReason({ ...kept.trip, share: entry.share }, today()) !== null) return undefined;
    return { entry, kept };
  }

  return {
    /** The trips document, or `undefined` while there has been nothing good to serve. */
    async document(): Promise<TrekDocument | undefined> {
      await loaded;
      await soon(refresh());
      const served = (overlay?.trips ?? []).flatMap((entry) => {
        const kept = good.get(entry.id);
        if (!kept) return [];
        // The share setting is the overlay's now, so a withdrawn link goes with it, and
        // where the trip stands is today's, also on an old copy.
        const trip: StoredTrip = { ...kept.trip, share: entry.share, status: statusOf(kept.trip, today()) };
        return [{ readAt: kept.readAt, trip: generate.decorate(trip, today()) }];
      });
      const [oldest] = served.map((one) => one.readAt).toSorted();
      if (!oldest) return undefined;
      return { schemaVersion: SCHEMA_VERSION, trips: served.map((one) => one.trip), readAt: oldest };
    },

    /** The plan share on this slug, as its page shows it, or `undefined` for any slug that is
     *  no plan share of a trip the reader has (ADR-019). */
    async share(slug: string): Promise<{ schemaVersion: number; readAt: string; trips: StoredTrip[] } | undefined> {
      const found = await planShare(slug);
      if (!found) return undefined;
      const { entry, kept } = found;
      const trip = generate.decorate({ ...kept.trip, share: entry.share, status: statusOf(kept.trip, today()) }, today());
      if (shareBlockedReason(trip, today()) !== null) return undefined;
      const page = planPage(trip, slug);
      sayPapers(entry.id, page.left);
      return { schemaVersion: SCHEMA_VERSION, readAt: kept.readAt, trips: [page.trip] };
    },

    /** A picture a plan share shows, by its address on the share (`/r/<slug>/t/...`). */
    async shareImage(slug: string, name: string): Promise<Image | undefined> {
      const picture = sharePicture(`/r/${slug}/t/${name}`);
      const found = picture && await planShare(slug);
      if (!picture || !found) return undefined;
      const { kept } = found;
      // What the share's document shows, not the hero or the journal it leaves out.
      return serveImage(`${TREK_KEY_PREFIX}${picture.upload}`, [{ ...kept.trip, heroImageKey: undefined, journal: undefined }]);
    },

    /** An image the document names, by its path: a TREK place or cover picture, or an
     *  Immich-linked photo. Anything else is `undefined`. */
    image: (path: string): Promise<Image | undefined> => serveImage(path),

    /** Resolves when no weather or road is being made. */
    idle: (): Promise<void> => generate.idle(),
  };
}

export type Reader = ReturnType<typeof createReader>;
