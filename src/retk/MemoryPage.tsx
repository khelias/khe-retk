import { useContext, useMemo, useState, type ReactNode } from 'react';
import type { Coords, JournalEntry, Trip } from '@/data/types';
import { SHARE_SITE_BASE } from '@/data/share';
import type { TripPhotos } from '@/data/photos';
import type { Locale, Text } from '@/lib/locale';
import { formatDateRange, nightText, shortDate, shortDateRange, t, weekdayShort } from '@/lib/i18n';
import { AtlasLink, type AtlasNav } from '@/components/AtlasLink';
import { Cover } from './Cover';
import { OpenPhoto } from './open-photo';
import { TapPhoto } from './Photo';
import { TripName } from './TripName';
import { drawnNameSides, tripMemory, type Memory as MemoryData, type MemoryDay, type MemoryStamp } from './memory';
import { tripPath } from './routes';
import './retk.css';

const copy = {
  numbers: { et: 'Reis numbrites', en: 'The trip in numbers' },
  route: { et: 'Teekond', en: 'The route' },
  stamps: { et: 'Peatused', en: 'The stops' },
  days: { et: 'Päevad', en: 'Days' },
  most: { et: 'Rekordid', en: 'Trip records' },
  longestDrive: { et: 'Pikim sõit', en: 'Longest drive' },
  longestStay: { et: 'Pikim peatus', en: 'Longest stay' },
  money: { et: 'Raha täpsemalt', en: 'Money in detail' },
  share: { et: 'Jaga sõpradega', en: 'Share with friends' },
  copied: { et: 'Link on kopeeritud', en: 'Link copied' },
  plan: { et: 'Ava kava', en: 'Open the plan' },
  and: { et: 'ja', en: 'and' },
  openHero: { et: 'Ava foto suurelt', en: 'Open the photo' },
  bye: { et: 'Head reisi!', en: 'Safe travels!' },
} satisfies Record<string, Text>;

const photoNumber = (n: number): Text => ({ et: `foto ${String(n)}`, en: `photo ${String(n)}` });

interface MemoryProps {
  trip: Trip;
  locale: Locale;
  /** The trip's photos: the atlas's picks (ADR-010 point 2), a plan share's (ADR-017 point 1), the demo's licensed files (ADR-018). */
  photos?: TripPhotos;
  /** The atlas's own links: money in Info, the plan in Päevad, and sharing. */
  atlas?: AtlasNav;
}

/**
 * Mälestus, the memory look-back (ADR-015): the hero, the trip's numbers on its
 * colour, the route drawn without a map, a stamp per base, the days, the most of
 * the trip and its total. A look-back share site shows it as its one page,
 * from what the share filter keeps and with a drawn cover (`memory.ts`).
 */
export function Memory({ trip, locale, photos, atlas }: MemoryProps) {
  const memory = useMemo(() => tripMemory(trip), [trip]);
  const dates = formatDateRange(memory.startDate, memory.endDate, locale);
  const hasLine = memory.pieces.some((piece) => piece.length > 1);
  const openPhoto = useContext(OpenPhoto);
  const hero = photos?.hero;
  const [heroFailed, setHeroFailed] = useState(false);
  return (
    <article className="retk-memory">
      <header className="retk-memory__hero">
        <Cover color={trip.color} art={trip.heroArt} photo={hero} onPhotoFail={() => { setHeroFailed(true); }} alt={t(trip.title, locale)} hero>
          <span className="retk-memory__dates">{dates}</span>
          <h1 className="retk-memory__title"><TripName trip={trip} locale={locale} /></h1>
        </Cover>
        {hero && openPhoto && !heroFailed ? (
          <button type="button" className="retk-memory__open" data-photo={hero} aria-label={t(copy.openHero, locale)} onClick={() => { openPhoto(hero); }} />
        ) : null}
      </header>

      {memory.stats.length > 0 ? (
        <dl className="retk-memory__stats" aria-label={t(copy.numbers, locale)}>
          {memory.stats.map((stat) => (
            <div key={t(stat.label, 'et')}>
              <dt>{t(stat.label, locale)}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <div className="retk-memory__body">
        {hasLine || memory.stamps.length > 0 ? (
          <section className="retk-memory__route" aria-labelledby="memory-route">
            <h2 id="memory-route">{t(copy.route, locale)}</h2>
            <div className="retk-memory__route-row">
              {hasLine ? <RouteDrawing memory={memory} locale={locale} /> : null}
              {memory.stamps.length > 0 ? (
                <ul className="retk-stamps" aria-label={t(copy.stamps, locale)}>
                  {memory.stamps.map((stamp, index) => (
                    <li key={`${stamp.id}-${String(index)}`}>
                      <Stamp stamp={stamp} index={index} locale={locale} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </section>
        ) : null}

        {memory.days.length > 0 ? (
          <section className="retk-memory__days" aria-labelledby="memory-days">
            <h2 id="memory-days">{t(copy.days, locale)}</h2>
            <MemoryDays days={memory.days} photos={photos} locale={locale} />
          </section>
        ) : null}

        <div className="retk-memory__end">
          <Most memory={memory} locale={locale} />
          {atlas ? <Total trip={trip} memory={memory} locale={locale} atlas={atlas} /> : null}
        </div>

        <p className="retk-memory__bye">{t(copy.bye, locale)}</p>
      </div>
    </article>
  );
}

/** `1. päev · L 5.12 · 21 km`. */
function dayLine(day: MemoryDay, locale: Locale): string {
  return [
    t({ et: `${String(day.number)}. päev`, en: `Day ${String(day.number)}` }, locale),
    day.date ? `${weekdayShort(day.date, locale)} ${shortDate(day.date, locale)}` : '',
    day.km ? `${String(day.km)} km` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** A day with a picked photo or a journal entry stands on its own; the days between run as rows. */
function MemoryDays({ days, photos, locale }: { days: readonly MemoryDay[]; photos?: TripPhotos; locale: Locale }) {
  const groups: (MemoryDay | MemoryDay[])[] = [];
  for (const day of days) {
    const last = groups.at(-1);
    if (day.journal || (day.date && photos?.days[day.date])) groups.push(day);
    else if (Array.isArray(last)) last.push(day);
    else groups.push([day]);
  }
  return (
    <div className="retk-memory__daylist">
      {groups.map((group) =>
        Array.isArray(group) ? (
          <ol key={group[0]?.id} className="retk-memory__rows">
            {group.map((day) => (
              <li key={day.id}>
                <span className="retk-memory__row-when">{day.date ? shortDate(day.date, locale) : String(day.number)}</span>
                <span>
                  <span className="retk-memory__row-title">{t(day.title, locale)}</span>
                  {day.subtitle ? <span className="retk-memory__row-sub">{t(day.subtitle, locale)}</span> : null}
                </span>
                <span className="retk-memory__row-km">{day.km ? `${String(day.km)} km` : ''}</span>
              </li>
            ))}
          </ol>
        ) : (
          <PhotoDay key={group.id} day={group} ids={group.date ? photos?.days[group.date] : undefined} locale={locale} />
        ),
      )}
    </div>
  );
}

/** A day's photos: the first large, the rest in a row under it (retk.css reads the count from the
 *  images still in the grid, so a photo that fails closes up and never leaves a hole). */
function PhotoDay({ day, ids = [], locale }: { day: MemoryDay; ids?: readonly string[]; locale: Locale }) {
  const title = t(day.title, locale);
  return (
    <article className="retk-memory__day">
      <header>
        <span className="retk-memory__day-line">{dayLine(day, locale)}</span>
        <h3>{title}</h3>
        {day.subtitle ? <p>{t(day.subtitle, locale)}</p> : null}
      </header>
      <div className="retk-memory__day-body">
        {ids.length > 0 ? <DayPhotos ids={ids} title={title} locale={locale} /> : null}
        {day.journal?.map((entry) => (
          <Entry key={entry.id} entry={entry} picked={ids} dayTitle={title} locale={locale} />
        ))}
      </div>
    </article>
  );
}

function DayPhotos({ ids, title, locale }: { ids: readonly string[]; title: string; locale: Locale }) {
  return (
    <div className="retk-memory__photos">
      {ids.map((id, i) => (
        <TapPhoto key={id} src={id} locale={locale} className="retk-memory__photo" alt={i === 0 ? title : `${title}, ${t(photoNumber(i + 1), locale)}`} lazy />
      ))}
    </div>
  );
}

/** A photo's asset, from a pick's address or a journal photo's. */
const assetOf = (src: string): string => src.slice(src.lastIndexOf('/') + 1).replace(/\.jpg$/, '');

function Entry({ entry, picked, dayTitle, locale }: { entry: JournalEntry; picked: readonly string[]; dayTitle: string; locale: Locale }) {
  const title = entry.title ? t(entry.title, locale) : '';
  // A photo already among the day's picks stands once.
  const assets = new Set(picked.map(assetOf));
  const photos = entry.photos?.filter((src) => !assets.has(assetOf(src))) ?? [];
  return (
    <div className="retk-entry">
      {title ? <h4>{title}</h4> : null}
      {entry.story ? <p>{t(entry.story, locale)}</p> : null}
      {photos.length > 0 ? <DayPhotos ids={photos} title={title || dayTitle} locale={locale} /> : null}
    </div>
  );
}

function Most({ memory, locale }: { memory: MemoryData; locale: Locale }) {
  const lines: ReactNode[] = [];
  const drive = memory.longestDrive;
  if (drive) {
    lines.push(
      <p key="drive">
        <strong>{t(copy.longestDrive, locale)}</strong> {drive.date ? `${shortDate(drive.date, locale)}: ` : ''}
        {t(drive.title, locale)}, {String(drive.km)} km
      </p>,
    );
  }
  const stay = memory.longestStay;
  if (stay) {
    const names = stay.names.map((name) => t(name, locale));
    const joined = names.length > 1 ? `${names.slice(0, -1).join(', ')} ${t(copy.and, locale)} ${names.at(-1) ?? ''}` : (names[0] ?? '');
    const nights = nightText(stay.nights, locale);
    const amount = names.length > 1 ? t({ et: `${names.length === 2 ? 'kumbki' : 'igaüks'} ${nights}`, en: `${nights} each` }, locale) : nights;
    lines.push(
      <p key="stay">
        <strong>{t(copy.longestStay, locale)}</strong> {joined}, {amount}
      </p>,
    );
  }
  if (lines.length === 0) return null;
  return (
    <section className="retk-memory__most" aria-labelledby="memory-most">
      <h2 id="memory-most">{t(copy.most, locale)}</h2>
      {lines}
    </section>
  );
}

/** The total and the atlas's actions: money in Info, sharing and the plan. */
function Total({ trip, memory, locale, atlas }: { trip: Trip; memory: MemoryData; locale: Locale; atlas: AtlasNav }) {
  const hasDays = memory.days.length > 0;
  if (!memory.total && !trip.shareSlug && !hasDays) return null;
  return (
    <div className="retk-memory__total">
      {memory.total ? (
        <>
          <span className="retk-memory__total-label">{t(memory.total.label, locale)}</span>
          <span className="retk-memory__total-sum">{t(memory.total.amount, locale)}</span>
          <AtlasLink nav={atlas} slug={tripPath(trip.id, 'info')} className="retk-memory__money">
            {t(copy.money, locale)}
          </AtlasLink>
        </>
      ) : null}
      <div className="retk-memory__actions">
        {trip.shareSlug ? <ShareButton title={t(trip.title, locale)} slug={trip.shareSlug} locale={locale} /> : null}
        {hasDays ? (
          <AtlasLink nav={atlas} slug={tripPath(trip.id, 'days')} className="retk-memory__plan">
            {t(copy.plan, locale)}
          </AtlasLink>
        ) : null}
      </div>
    </div>
  );
}

/** The trip's share site, by the phone's own share sheet, or a copied link where there is none. */
function ShareButton({ title, slug, locale }: { title: string; slug: string; locale: Locale }) {
  const [copied, setCopied] = useState<boolean | string>(false);
  const url = `${SHARE_SITE_BASE}${slug}/`;
  const share = async () => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
      } catch {
        // Closed without sharing.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // The clipboard was refused: the address itself is shown to copy by hand.
      setCopied(url);
    }
  };
  return (
    <>
      <button type="button" className="retk-memory__share" onClick={() => { void share(); }}>
        {t(copy.share, locale)}
      </button>
      <span className="retk-memory__copied" role="status">{copied === true ? t(copy.copied, locale) : copied || ''}</span>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*  Teekond: the route as a drawing, without a map, so it reads offline       */
/* -------------------------------------------------------------------------- */

const DRAW_W = 360;
const PAD = 14;

/** At most this many points of a road: enough for its shape, small enough for a page. */
const MAX_POINTS = 400;

function RouteDrawing({ memory, locale }: { memory: MemoryData; locale: Locale }) {
  const drawing = useMemo(() => project(memory), [memory]);
  const names = memory.stamps.map((stamp) => t(stamp.name, locale));
  const label = [...new Set(names)].join(', ');
  const sides = drawnNameSides(drawing.stops, memory.stamps.map((stamp) => stamp.nights), DRAW_W / 2);
  return (
    <svg
      className="retk-memory__map"
      viewBox={`0 0 ${String(DRAW_W)} ${String(drawing.height)}`}
      role="img"
      aria-label={`${t(copy.route, locale)}: ${label}`}
    >
      {drawing.jumps ? <path d={drawing.jumps} className="retk-memory__jump" /> : null}
      <path d={drawing.path} className="retk-memory__road" strokeDasharray={memory.road ? undefined : '6 6'} />
      {drawing.stops.map(([x, y], index) => {
        const side = sides[index];
        return (
          <g key={`${memory.stamps[index]?.id ?? ''}-${String(index)}`}>
            <circle cx={x} cy={y} r="4.5" className="retk-memory__dot" />
            {side ? (
              <text x={x + (side === 'left' ? -8 : 8)} y={y - 7} textAnchor={side === 'left' ? 'end' : 'start'}>
                {names[index]}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

/** The route and the bases in the drawing's box: longitude shrunk by the latitude's
 *  cosine, so the shape is the map's, north up. */
function project({ pieces, jumps, stamps }: MemoryData) {
  const points = pieces.flat();
  const step = Math.max(1, Math.ceil(points.length / MAX_POINTS));
  const thinned = (line: readonly Coords[]) => line.filter((_, index) => index % step === 0 || index === line.length - 1);
  // The box from every point, not only those drawn, so no corner of the road falls outside it.
  const all = [...points, ...jumps.flat(), ...stamps.map((stamp) => stamp.coords)];
  const lats = all.map(([lat]) => lat);
  const lons = all.map(([, lon]) => lon);
  const k = Math.cos(((Math.min(...lats) + Math.max(...lats)) / 2) * (Math.PI / 180));
  const minX = Math.min(...lons) * k;
  const spanX = Math.max(Math.max(...lons) * k - minX, 1e-6);
  const maxLat = Math.max(...lats);
  const spanY = Math.max(maxLat - Math.min(...lats), 1e-6);
  const scale = Math.min((DRAW_W - 2 * PAD) / spanX, (300 - 2 * PAD) / spanY);
  const height = Math.max(160, Math.round(spanY * scale + 2 * PAD));
  const offsetX = (DRAW_W - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;
  const at = ([lat, lon]: Coords): [number, number] => [
    Math.round((offsetX + (lon * k - minX) * scale) * 10) / 10,
    Math.round((offsetY + (maxLat - lat) * scale) * 10) / 10,
  ];
  const pathOf = (lines: readonly (readonly Coords[])[]) =>
    lines.flatMap((line) => line.map((point, index) => `${index === 0 ? 'M' : 'L'}${at(point).join(' ')}`)).join(' ');
  return {
    path: pathOf(pieces.map(thinned)),
    jumps: pathOf(jumps),
    height,
    stops: stamps.map((stamp) => at(stamp.coords)),
  };
}

/* -------------------------------------------------------------------------- */
/*  A stamp per base                                                           */
/* -------------------------------------------------------------------------- */

/** The name in one or two lines, split at the space nearest its middle. */
function nameLines(name: string): string[] {
  if (name.length <= 9 || !name.includes(' ')) return [name];
  const middle = name.length / 2;
  let best = -1;
  for (let i = name.indexOf(' '); i !== -1; i = name.indexOf(' ', i + 1)) {
    if (best === -1 || Math.abs(i - middle) < Math.abs(best - middle)) best = i;
  }
  return [name.slice(0, best), name.slice(best + 1)];
}

const SHAPES = ['ring', 'tag', 'disc', 'diamond'] as const;
const TILTS = [-6, 4, -3, 5, -5, 3];

/** A passport stamp in the trip colour: four shapes in turn, each a little askew. */
function Stamp({ stamp, index, locale }: { stamp: MemoryStamp; index: number; locale: Locale }) {
  const shape = SHAPES[index % SHAPES.length] ?? 'ring';
  const name = t(stamp.name, locale);
  const lines = nameLines(name);
  const longest = Math.max(...lines.map((line) => line.length));
  const size = Math.min(17, Math.max(10, Math.floor(118 / Math.max(longest, 1))));
  const top = 50 - ((lines.length - 1) * (size + 1)) / 2;
  const dates = shortDateRange(stamp.from, stamp.to, locale);
  return (
    <svg
      className={`retk-stamp retk-stamp--${shape}`}
      viewBox="0 0 104 104"
      role="img"
      aria-label={`${name}, ${dates}`}
      style={{ rotate: `${String(TILTS[index % TILTS.length] ?? 0)}deg` }}
    >
      {shape === 'ring' ? (
        <>
          <circle cx="52" cy="52" r="48" className="retk-stamp__edge" />
          <circle cx="52" cy="52" r="39" className="retk-stamp__edge retk-stamp__edge--thin" />
        </>
      ) : null}
      {shape === 'tag' ? <rect x="5" y="14" width="94" height="76" rx="10" className="retk-stamp__edge" /> : null}
      {shape === 'disc' ? (
        <>
          <circle cx="52" cy="52" r="48" className="retk-stamp__fill" />
          <circle cx="52" cy="52" r="40" className="retk-stamp__edge retk-stamp__edge--dash" />
        </>
      ) : null}
      {shape === 'diamond' ? <path d="M52 4 L100 52 L52 100 L4 52 Z" className="retk-stamp__edge" /> : null}
      <text x="52" y={top} fontSize={size} className="retk-stamp__name">
        {lines.map((line, row) => (
          <tspan key={line} x="52" dy={row === 0 ? 0 : size + 1}>
            {line}
          </tspan>
        ))}
      </text>
      <text x="52" y={top + lines.length * (size + 1) + 6} fontSize={dates.length > 9 ? 8.5 : 10} className="retk-stamp__date">
        {dates}
      </text>
    </svg>
  );
}
