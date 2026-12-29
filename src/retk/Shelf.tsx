import { useMemo, useState, type ReactNode } from 'react';
import { SiteFooter } from '@khelias/ui/react';
import { ChevronDown } from 'lucide-react';
import type { Trip } from '@/data/types';
import type { TripPhotos } from '@/data/photos';
import type { Locale, Text } from '@/lib/locale';
import { formatDateRange, monthShortOf, nightText, t, tripCountText, tripDayText } from '@/lib/i18n';
import { stopById, tripLastDay } from '@/lib/trip-helpers';
import { currentDayIndex } from '@/lib/trip-resources';
import { dayDistances } from '@/lib/trip-map';
import { useToday } from '@/lib/use-now';
import { buildMode } from '@/lib/build-mode';
import { AtlasLink, type AtlasNav } from '@/components/AtlasLink';
import { OfflineLine } from '@/components/OfflineLine';
import { Cover } from './Cover';
import { RetkMark } from './RetkMark';
import { Switches } from './RetkTrip';
import { TripName } from './TripName';
import { buildShelf, daysUntil, tripDayOf, tripKm, yearCounts, type ShelfYear } from './shelf-groups';
import './retk.css';

const copy = {
  trips: { et: 'Reisid', en: 'Trips' },
  underWay: { et: 'Praegu reisil', en: 'On the road' },
  today: { et: 'Täna', en: 'Today' },
  tomorrow: { et: 'Homme', en: 'Tomorrow' },
  planning: { et: 'kava pooleli', en: 'plan in progress' },
  pageLinks: { et: 'Lehe lingid', en: 'Page links' },
  code: { et: 'Kood GitHubis', en: 'Code on GitHub' },
} satisfies Record<string, Text>;

interface ShelfProps {
  trips: readonly Trip[];
  locale: Locale;
  nav: AtlasNav;
  /** The atlas's own header (estate ADR-035 point 15); the demo shows the
   *  shelf under the family header instead and leaves these out. */
  header?: {
    isDark: boolean;
    onLocaleChange: (locale: Locale) => void;
    onToggleTheme: () => void;
  };
  /** A line over the shelf, such as the sign-in offer of the installed app. */
  notice?: ReactNode;
  /** The photos by trip id: the atlas's picks (ADR-010 point 2), the demo's licensed files (ADR-018). */
  photos?: ReadonlyMap<string, TripPhotos>;
  /** A quiet line after the last year, such as the demo's frozen date. */
  endNote?: string;
  /** The app's own code, linked after the last year on the demo (estate ADR-035 point 6). */
  codeHref?: string;
  /** A line over everything, such as the demo's note that its trips are in Estonian. */
  topNote?: string;
}

/** `3 reisi · 32 ööd`. */
function countText(years: readonly ShelfYear[], locale: Locale): string {
  const { trips, nights } = yearCounts(years);
  return `${tripCountText(trips, locale)} · ${nightText(nights, locale)}`;
}

/** `juuli`, `sept–okt`: the months a trip spans, its year being the shelf's. */
function monthsText(trip: Trip, locale: Locale): string {
  const first = monthShortOf(trip.startDate, locale);
  const last = monthShortOf(tripLastDay(trip), locale);
  return first === last ? first : `${first}–${last}`;
}

/**
 * The atlas home (ADR-016): the trip under way and the next ones on top, then
 * the years as covers, the three latest open and the older ones folded. The
 * same shelf is the demo's home under the family header.
 */
export function Shelf({ trips, locale, nav, header, notice, photos, endNote, codeHref, topNote }: ShelfProps) {
  const today = useToday();
  const shelf = useMemo(() => buildShelf(trips, today), [trips, today]);
  // The demo's shelf sits in the family frame's own main.
  const Main = header ? 'main' : 'div';

  return (
    <div className={`retk retk-shelf${header ? '' : ' retk-shelf--framed'}`}>
      {header ? (
        <header className="retk-shelf__top">
          <h1 className="retk-brand">
            <RetkMark />
            retk
          </h1>
          <div className="retk-shelf__actions">
            <Switches locale={locale} isDark={header.isDark} onLocaleChange={header.onLocaleChange} onToggleTheme={header.onToggleTheme} />
          </div>
        </header>
      ) : (
        <h1 className="visually-hidden">{t(copy.trips, locale)}</h1>
      )}
      <Main className="retk-shelf__main">
        {notice}
        {topNote ? <p className="retk-shelf__lang">{topNote}</p> : null}
        <OfflineLine locale={locale} />
        {shelf.top.length > 0 ? (
          <ul className="retk-shelf__now">
            {shelf.top.map((trip) => (
              <li key={trip.id}>
                <TopCover trip={trip} today={today} locale={locale} nav={nav} wide={shelf.top.length === 1} photos={photos?.get(trip.id)} />
              </li>
            ))}
          </ul>
        ) : null}
        {shelf.open.map((year) => (
          <YearSection key={year.year} year={year} heading="h2" locale={locale} nav={nav} photos={photos} />
        ))}
        {shelf.folded.length > 0 ? (
          <div className="retk-folds">
            {shelf.folded.map((fold) => (
              <Fold key={fold.label} label={fold.label} years={fold.years} locale={locale} nav={nav} photos={photos} />
            ))}
          </div>
        ) : null}
        {codeHref ? (
          <SiteFooter label={t(copy.pageLinks, locale)} code={{ label: t(copy.code, locale), href: codeHref }} links={[]} />
        ) : null}
        {endNote ? <p className="retk-shelf__end">{endNote}</p> : null}
      </Main>
    </div>
  );
}

type Photos = ReadonlyMap<string, TripPhotos> | undefined;

function Fold({ label, years, locale, nav, photos }: { label: string; years: readonly ShelfYear[]; locale: Locale; nav: AtlasNav; photos: Photos }) {
  const [open, setOpen] = useState(false);
  const id = `fold-${label}`;
  return (
    <section className="retk-fold">
      <h2>
        <button type="button" className="retk-fold__head" aria-expanded={open} aria-controls={id} onClick={() => { setOpen(!open); }}>
          <span className="retk-fold__label">{label}</span>
          <span className="retk-fold__count">{countText(years, locale)}</span>
          <ChevronDown className="retk-icon" aria-hidden="true" />
        </button>
      </h2>
      {/* Its covers are made only once it opens. A single year needs no heading of its own. */}
      <div id={id} hidden={!open}>
        {open && years.length === 1 ? <Covers year={years[0]!} locale={locale} nav={nav} photos={photos} /> : null}
        {open && years.length > 1
          ? years.map((year) => <YearSection key={year.year} year={year} heading="h3" locale={locale} nav={nav} photos={photos} />)
          : null}
      </div>
    </section>
  );
}

/** An open year: its heading and count, then its covers, the latest trip leading in a top-level year. */
function YearSection({ year, heading: Heading, locale, nav, photos }: { year: ShelfYear; heading: 'h2' | 'h3'; locale: Locale; nav: AtlasNav; photos: Photos }) {
  return (
    <section className={`retk-year${Heading === 'h3' ? ' retk-year--inner' : ''}`} aria-labelledby={`year-${year.year}`}>
      <div className="retk-year__head">
        <Heading id={`year-${year.year}`}>{year.year}</Heading>
        <span>{countText([year], locale)}</span>
      </div>
      <Covers year={year} lead={Heading === 'h2'} locale={locale} nav={nav} photos={photos} />
    </section>
  );
}

function Covers({ year, lead = false, locale, nav, photos }: { year: ShelfYear; lead?: boolean; locale: Locale; nav: AtlasNav; photos: Photos }) {
  return (
    <ul className={`retk-covers${lead ? ' has-lead' : ''}`}>
      {year.trips.map((trip) => (
        <li key={trip.id}>
          <AtlasLink nav={nav} slug={trip.id} className="retk-cover-link">
            <Cover color={trip.color} art={trip.heroArt} photo={photos?.get(trip.id)?.hero} smallPhoto={photos?.get(trip.id)?.cover} lazy image={stockCover(trip)}>
              <span className="retk-cover__title"><TripName trip={trip} locale={locale} /></span>
              <span className="retk-cover__facts">{coverFacts(trip, locale)}</span>
            </Cover>
          </AtlasLink>
        </li>
      ))}
    </ul>
  );
}

/** A trip's stock hero photo for its cover, in the atlas and on a plan
 *  share's shelf, which ships it (ADR-017 point 1); the demo's licensed hero
 *  comes through `photos` (ADR-018). */
function stockCover(trip: Trip): string | undefined {
  return buildMode === 'demo' ? undefined : trip.heroImage;
}

/** Facts on one line, or broken after a dot on a narrow cover: no fact splits at its space. */
const joinFacts = (facts: readonly string[]): string =>
  facts
    .filter(Boolean)
    .map((fact) => fact.replaceAll(' ', '\u00a0'))
    .join('\u00a0· ');

/** `juuli · 7 ööd · 965 km`. */
function coverFacts(trip: Trip, locale: Locale): string {
  const km = tripKm(trip);
  return joinFacts([monthsText(trip, locale), nightText(trip.nights, locale), km === undefined ? '' : `${String(km)} km`]);
}

/** The trip under way, with today's day and base, or a trip ahead, with how
 *  far off it is and its dates. */
function TopCover({ trip, today, locale, nav, wide, photos }: { trip: Trip; today: string; locale: Locale; nav: AtlasNav; wide: boolean; photos?: TripPhotos }) {
  const until = daysUntil(trip.startDate, today);
  let over: string;
  let facts: string;
  if (until <= 0) {
    const { day, of } = tripDayOf(trip, today);
    over = `${t(copy.underWay, locale)} · ${tripDayText(day, of, locale)}`;
    const card = trip.itinerary?.[currentDayIndex(trip, today)];
    const base = card?.stopId ? stopById(trip, card.stopId) : undefined;
    const km = card ? dayDistances(trip).get(card.id) : undefined;
    facts = base ? joinFacts([`${t(copy.today, locale)}: ${t(base.shortName, locale)}`, km ? `${String(km)} km` : '']) : '';
  } else {
    over = until === 1 ? t(copy.tomorrow, locale) : t({ et: `${String(until)} päeva pärast`, en: `In ${String(until)} days` }, locale);
    facts = joinFacts([formatDateRange(trip.startDate, tripLastDay(trip), locale), trip.status === 'planning' ? t(copy.planning, locale) : '']);
  }
  return (
    <AtlasLink nav={nav} slug={trip.id} className="retk-cover-link retk-cover-link--top">
      <Cover color={trip.color} art={trip.heroArt} photo={photos?.hero} smallPhoto={photos?.cover} image={stockCover(trip)} artAtEnd={wide} over={<span className="retk-cover__chip">{over}</span>}>
        <span className="retk-cover__title"><TripName trip={trip} locale={locale} /></span>
        {facts ? <span className="retk-cover__facts">{facts}</span> : null}
      </Cover>
    </AtlasLink>
  );
}
