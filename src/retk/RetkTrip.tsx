import { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { roomHref } from '@khelias/ui/rooms';
import kheMark from '@khelias/ui/mark.svg';
import { BookImage, ChevronLeft, Clock, Info, List, Map as MapIcon, Moon, Sun } from 'lucide-react';
import type { DayCard, DayEvent, StayCard, Trip } from '@/data/types';
import type { TripPhotos } from '@/data/photos';
import type { Locale, Text } from '@/lib/locale';
import { chromeCopy, supportedLocales } from '@/lib/locale';
import { t } from '@/lib/i18n';
import { buildMode } from '@/lib/build-mode';
import { hasPracticalInfo, routeStops, tripPhase } from '@/lib/trip-helpers';
import { currentDayIndex } from '@/lib/trip-resources';
import { dayDistances } from '@/lib/trip-map';
import { useToday } from '@/lib/use-now';
import { AtlasLink, type AtlasNav } from '@/components/AtlasLink';
import { ItinerarySection } from '@/components/trip/ItinerarySection';
import { LodgingDirectory } from '@/components/trip/LodgingDirectory';
import { PracticalInfo } from '@/components/trip/PracticalInfo';
import { RouteOverview } from '@/components/trip/RouteOverview';
import { TripHero } from '@/components/trip/TripHero';
import { tripColorStyle } from './colors';
import { DayEnd, DaySwipe, DayView, Kava, Today, TripDays } from './Days';
import { BudgetSheet, Info as InfoView, StaySheet } from './Info';
import { Memory } from './MemoryPage';
import { RetkMark } from './RetkMark';
import { StepSheet } from './StepSheet';
import { TripName } from './TripName';
import { OpenPhoto } from './open-photo';
import { OpenStay } from './open-stay';
import { PhotoViewer } from './Photo';
import { OpenWeather } from './open-weather';
import { tripPath, type TripRouteView } from './routes';
import { useIdle, usePrinting, useWide } from './use-media';
import { WeatherSheet } from './Weather';
import './retk.css';

// MapLibre is heavy: the map loads with the view that shows it (AGENTS.md rule 7),
// and on a computer with the print plan (ARCHITECTURE.md, Print).
const RetkMap = lazy(() => import('./RetkMap').then((m) => ({ default: m.RetkMap })));

interface RetkTripProps {
  trip: Trip;
  view: TripRouteView;
  /** The day of a `day` view. */
  dayId?: string;
  locale: Locale;
  isDark: boolean;
  nav: AtlasNav;
  onLocaleChange: (locale: Locale) => void;
  onToggleTheme: () => void;
  /** A line over the view, such as the sign-in offer of the installed app. */
  notice?: ReactNode;
  /** The trip's photos (ADR-010 point 2, ADR-018). */
  photos?: TripPhotos;
}

/** What the page shows: the phone's views, or the computer's two. */
type Shown = 'memory' | 'today' | 'days' | 'day' | 'map' | 'info' | 'plan';

const copy = {
  trips: { et: 'Reisid', en: 'Trips' },
  all: { et: 'Kõik reisid', en: 'All trips' },
  today: { et: 'Täna', en: 'Today' },
  days: { et: 'Päevad', en: 'Days' },
  map: { et: 'Kaart', en: 'Map' },
  info: { et: 'Info', en: 'Info' },
  plan: { et: 'Kava', en: 'Plan' },
  memory: { et: 'Mälestus', en: 'Memory' },
  views: { et: 'Reisi vaated', en: 'Trip views' },
  language: { et: 'Keel', en: 'Language' },
  dark: { et: 'Tume teema', en: 'Dark theme' },
} satisfies Record<string, Text>;

/** The phone view a route opens: `/<trip>` is Täna on a trip day, else
 *  Päevad; a trip without days has only Kaart and Info. */
function phoneView(view: Exclude<TripRouteView, 'recap'>, tripDay: boolean, hasDays: boolean): Shown {
  if (!hasDays && (view === 'start' || view === 'days' || view === 'day')) return 'info';
  return view === 'start' ? (tripDay ? 'today' : 'days') : view;
}

/**
 * The retk trip page (ADR-015): a set of views, each at its own address, in
 * its own look and without the family header (estate ADR-035 point 15). The
 * phone has Täna on a trip day, Päevad with a day view behind each row, Kaart
 * and Info under a pill nav; a computer has Kava, Kaart and Info under a bar. A trip
 * that is over opens on Mälestus, its look-back, first in both. The page
 * prints the whole plan whatever view is open. A plan share is this page too,
 * its way back leading to the share's own shelf (ADR-017).
 */
export function RetkTrip({ trip, view, dayId, locale, isDark, nav, onLocaleChange, onToggleTheme, notice, photos }: RetkTripProps) {
  const wide = useWide();
  const printing = usePrinting();
  const idle = useIdle(wide);
  const today = useToday();
  const todayIndex = currentDayIndex(trip, today);
  const tripDay = todayIndex >= 0;
  // Over once its last day has gone; the flight home is still a trip day.
  const over = tripPhase(trip, today) === 'past';
  const distances = useMemo(() => dayDistances(trip), [trip]);

  // A day id no day has (a stale link) opens the days.
  const day = view === 'day' ? trip.itinerary?.find((card) => card.id === dayId) : undefined;
  const opened = view === 'day' && !day ? 'days' : view;
  const hasDays = Boolean(trip.itinerary?.length);
  const shown: Shown =
    opened === 'recap' || (opened === 'start' && over)
      ? 'memory'
      : wide
        ? opened === 'info' || (!hasDays && opened !== 'map') ? 'info' : opened === 'map' ? 'map' : 'plan'
        : phoneView(opened, tripDay, hasDays);

  // An open step, stay, budget row, day's weather or photo is a history entry of its own, so Back closes it.
  // Closing it goes back off that entry rather than unmarking it, so no copy
  // of the view is left for Back to stop on.
  const [sheetFor, setSheetFor] = useState<{ step: DayEvent } | { stay: StayCard } | { budget: number } | { weather: DayCard } | { photo: string } | null>(null);
  // A back() under way, and the view to go to once it lands.
  const leaving = useRef<{ then?: string } | null>(null);
  const navGo = useRef(nav.go);
  useEffect(() => { navGo.current = nav.go; });
  useEffect(() => {
    const marked = () => Boolean((window.history.state as { retkStep?: string } | null)?.retkStep);
    const leave = (then?: string) => {
      leaving.current = { then };
      window.history.back();
    };
    // An entry still marked after a reload or a Forward opens nothing.
    if (marked()) leave();
    const onPop = () => {
      setSheetFor(null);
      const then = leaving.current?.then;
      leaving.current = null;
      if (marked()) leave(then);
      else if (then !== undefined) navGo.current(then);
    };
    window.addEventListener('popstate', onPop);
    return () => { window.removeEventListener('popstate', onPop); };
  }, []);
  const openSheet = useCallback((mark: string, next: NonNullable<typeof sheetFor>) => {
    // The mark of a closed rooms menu (@khelias/ui/back) belongs to the entry below.
    window.history.pushState({ ...(window.history.state as object | null), kheLayers: undefined, retkStep: mark }, '', window.location.href);
    setSheetFor(next);
  }, []);
  const openStepSheet = useCallback((event: DayEvent) => { openSheet(event.id, { step: event }); }, [openSheet]);
  const openStaySheet = useCallback((stay: StayCard) => { openSheet(`stay:${stay.id}`, { stay }); }, [openSheet]);
  const openBudgetSheet = useCallback((index: number) => { openSheet(`budget:${String(index)}`, { budget: index }); }, [openSheet]);
  const openWeatherSheet = useCallback((card: DayCard) => { openSheet(`weather:${card.id}`, { weather: card }); }, [openSheet]);
  const openPhoto = useCallback((src: string) => { openSheet('photo', { photo: src }); }, [openSheet]);
  const closeStepSheet = useCallback(() => {
    if (leaving.current) return;
    if ((window.history.state as { retkStep?: string } | null)?.retkStep) {
      leaving.current = {};
      window.history.back();
    } else setSheetFor(null);
  }, []);
  // Going to another view or day closes an open step first.
  const closingNav = useMemo<AtlasNav>(
    () => ({
      href: nav.href,
      go: (slug) => {
        if (leaving.current) return;
        if ((window.history.state as { retkStep?: string } | null)?.retkStep) {
          leaving.current = { then: slug };
          window.history.back();
        } else nav.go(slug);
      },
    }),
    [nav],
  );
  // Kava and a day view open on the day named, else today, else the first day.
  const viewDay = day ?? trip.itinerary?.[Math.max(todayIndex, 0)];
  // A step stays open only while its day is the one on screen, or on Kaart, which has every day's.
  const stepOnScreen = (step: DayEvent) =>
    shown === 'map' ? Boolean(trip.itinerary?.some((card) => card.events.includes(step))) : Boolean(viewDay?.events.includes(step));
  const sheet = sheetFor && 'step' in sheetFor && stepOnScreen(sheetFor.step) ? (
    <StepSheet trip={trip} event={sheetFor.step} locale={locale} modal={!wide || shown === 'map'} onClose={closeStepSheet} />
  ) : null;
  // A stay's sheet is over whichever view opened it.
  const staySheet = sheetFor && 'stay' in sheetFor ? (
    <StaySheet stay={sheetFor.stay} locale={locale} modal onClose={closeStepSheet} />
  ) : null;
  const budgetRow = sheetFor && 'budget' in sheetFor ? trip.budget?.[sheetFor.budget] : undefined;
  const budgetSheet = budgetRow && sheetFor && 'budget' in sheetFor ? (
    <BudgetSheet trip={trip} row={budgetRow} index={sheetFor.budget} locale={locale} today={today} onClose={closeStepSheet} />
  ) : null;
  const weatherSheet = sheetFor && 'weather' in sheetFor ? (
    <WeatherSheet trip={trip} day={sheetFor.weather} locale={locale} today={today} onClose={closeStepSheet} />
  ) : null;
  // A picked photo opens with the rest of its day's.
  const photo = sheetFor && 'photo' in sheetFor ? sheetFor.photo : undefined;
  const [photoDate, picked] = Object.entries(photos?.days ?? {}).find(([, set]) => photo !== undefined && set.includes(photo)) ?? [];
  // A journal entry's photo opens with the rest of the entry's.
  const entry = photo === undefined ? undefined : trip.journal?.find((one) => one.photos?.includes(photo));
  const photoSet = picked ?? entry?.photos;
  const date = photoDate ?? entry?.date;
  const photoDay = date ? trip.itinerary?.find((card) => card.date === date) : undefined;
  const viewer = photo !== undefined ? (
    <PhotoViewer photos={photoSet ?? [photo]} src={photo} title={t(entry?.title ?? photoDay?.title ?? trip.title, locale)} locale={locale} onClose={closeStepSheet} />
  ) : null;
  const style = tripColorStyle(trip.color) as CSSProperties;
  const BarTitle = shown === 'memory' ? 'p' : 'h1';

  // A trip that is over leads with Mälestus at its own address, and its plan moves to Päevad's.
  const memoryLink = over ? [{ view: 'start' as const, shown: ['memory' as const], label: copy.memory, Icon: BookImage }] : [];
  const links: { view: TripRouteView; shown: Shown[]; label: Text; Icon: typeof Clock }[] = wide
    ? [
        ...memoryLink,
        ...(hasDays ? [{ view: over ? ('days' as const) : ('start' as const), shown: ['plan' as const], label: copy.plan, Icon: List }] : []),
        { view: 'map', shown: ['map'], label: copy.map, Icon: MapIcon },
        { view: 'info', shown: ['info'], label: copy.info, Icon: Info },
      ]
    : [
        ...memoryLink,
        ...(tripDay ? [{ view: 'start' as const, shown: ['today' as const], label: copy.today, Icon: Clock }] : []),
        ...(hasDays ? [{ view: 'days' as const, shown: ['days' as const, 'day' as const], label: copy.days, Icon: List }] : []),
        { view: 'map', shown: ['map'], label: copy.map, Icon: MapIcon },
        { view: 'info', shown: ['info'], label: copy.info, Icon: Info },
      ];

  const viewNav = (
    <nav className={wide ? 'retk-tabs' : 'retk-nav'} aria-label={t(copy.views, locale)}>
      {links.map(({ view: target, shown: marks, label, Icon }) => (
        <AtlasLink key={target} nav={closingNav} slug={tripPath(trip.id, target)} className="retk-nav__item" current={marks.includes(shown)}>
          {wide ? null : <Icon className="retk-icon" aria-hidden="true" />}
          {t(label, locale)}
        </AtlasLink>
      ))}
    </nav>
  );

  return (
    <div className="retk" style={style} data-shown={shown}>
      <header className={wide ? 'retk-bar' : 'retk-top'}>
        {/* A visitor of the demo came from khe.ee; the family's own atlas is nobody's room. */}
        {buildMode === 'demo' ? (
          <a className="retk-khe" href={roomHref('home', locale)} aria-label={chromeCopy[locale].siteHomeAria}>
            <img src={kheMark} alt="" width="32" height="32" />
          </a>
        ) : null}
        <AtlasLink nav={closingNav} slug="" className="retk-back" label={wide ? t(copy.all, locale) : undefined}>
          {wide ? <span className="retk-mark"><RetkMark size={28} />retk</span> : <><ChevronLeft className="retk-icon" aria-hidden="true" />{t(copy.trips, locale)}</>}
        </AtlasLink>
        {/* On Mälestus the hero holds the page's heading. */}
        {wide ? <BarTitle className="retk-bar__title">{t(trip.title, locale)}</BarTitle> : null}
        {wide ? viewNav : null}
        <Switches locale={locale} isDark={isDark} onLocaleChange={onLocaleChange} onToggleTheme={onToggleTheme} />
      </header>

      <OpenPhoto.Provider value={openPhoto}>
      <OpenStay.Provider value={openStaySheet}>
      <OpenWeather.Provider value={openWeatherSheet}>
      <main className={`retk-main${shown === 'memory' ? ' retk-main--memory' : ''}`}>
        {notice}
        {shown === 'memory' ? <Memory trip={trip} locale={locale} photos={photos} atlas={closingNav} /> : <View
          shown={shown}
          wide={wide}
          trip={trip}
          locale={locale}
          isDark={isDark}
          today={today}
          tripDay={tripDay}
          nav={closingNav}
          distances={distances}
          onOpenStep={openStepSheet}
          onOpenRow={openBudgetSheet}
          sheet={sheet}
          day={viewDay}
          credits={photos?.credits}
        />}
        {staySheet}
        {budgetSheet}
        {weatherSheet}
        {viewer}
      </main>
      </OpenWeather.Provider>
      </OpenStay.Provider>
      </OpenPhoto.Provider>

      {wide ? null : viewNav}

      {printing || idle ? <PrintPlan trip={trip} locale={locale} today={today} printing={printing} /> : null}
    </div>
  );
}

/** The language and theme switches of an atlas header. */
export function Switches({ locale, isDark, onLocaleChange, onToggleTheme }: Pick<RetkTripProps, 'locale' | 'isDark' | 'onLocaleChange' | 'onToggleTheme'>) {
  return (
    <div className="retk-switches">
      <div className="retk-lang" role="group" aria-label={t(copy.language, locale)}>
        {supportedLocales.map((code) => (
          <button key={code} type="button" aria-pressed={code === locale} onClick={() => { onLocaleChange(code); }}>
            {code.toUpperCase()}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="retk-theme"
        aria-label={t(copy.dark, locale)}
        aria-pressed={isDark}
        onClick={onToggleTheme}
      >
        {isDark ? <Sun className="retk-icon" aria-hidden="true" /> : <Moon className="retk-icon" aria-hidden="true" />}
      </button>
    </div>
  );
}

interface ViewProps {
  shown: Shown;
  wide: boolean;
  onOpenStep: (event: DayEvent) => void;
  onOpenRow: (index: number) => void;
  /** The open step: the sheet over a phone view, the panel in Kava. */
  sheet: ReactNode;
  /** The day a day view or Kava opens on. */
  day?: DayCard;
  nav: AtlasNav;
  distances: ReadonlyMap<string, number>;
  trip: Trip;
  locale: Locale;
  isDark: boolean;
  today: string;
  tripDay: boolean;
  /** The demo photos' credits, for the end of Info. */
  credits?: TripPhotos['credits'];
}

function View({ shown, wide, onOpenStep, onOpenRow, sheet, trip, locale, isDark, today, tripDay, day, nav, distances, credits }: ViewProps): ReactNode {
  if (!trip.itinerary && !trip.stays && !hasPracticalInfo(trip) && !trip.routeCoordinates?.length) {
    return (
      <p className="retk-empty">
        {t(
          tripPhase(trip, today) === 'past'
            ? { et: 'Sellest reisist on kirjas ainult aeg ja koht.', en: 'Only the time and place of this trip are on record.' }
            : { et: 'Selle reisi kava on veel koostamisel.', en: 'This trip’s plan is still being put together.' },
          locale,
        )}
      </p>
    );
  }
  if (trip.itinerary && (shown === 'days' || (shown === 'day' && !day))) {
    return <TripDays trip={trip} locale={locale} today={today} nav={nav} distances={distances} />;
  }
  if (shown === 'day' && day) {
    return (
      <>
        <DaySwipe trip={trip} day={day} nav={nav}>
          <DayView trip={trip} day={day} locale={locale} today={today} km={distances.get(day.id)} heading="h1" onOpenStep={onOpenStep} />
          <DayEnd trip={trip} day={day} locale={locale} today={today} isDark={isDark} nav={nav} onOpenStep={onOpenStep} />
        </DaySwipe>
        {sheet}
      </>
    );
  }
  if (shown === 'plan' && day) {
    return (
      <Kava
        trip={trip}
        locale={locale}
        today={today}
        nav={nav}
        distances={distances}
        day={day}
        isDark={isDark}
        onOpenStep={onOpenStep}
        panel={sheet}
      />
    );
  }
  if (shown === 'today' && day) {
    return (
      <>
        <Today trip={trip} day={day} locale={locale} today={today} km={distances.get(day.id)} onOpenStep={onOpenStep} />
        {sheet}
      </>
    );
  }
  if (shown === 'map') {
    return (
      <>
        {/* On a computer the bar holds the page's heading. */}
        {wide ? null : <h1 className="retk-title"><TripName trip={trip} locale={locale} /></h1>}
        <Suspense fallback={<div className="retk-map-wait" />}>
          <RetkMap key={today} trip={trip} locale={locale} isDark={isDark} today={today} todayCard={tripDay ? day : undefined} onOpenStep={onOpenStep} />
        </Suspense>
        {sheet}
      </>
    );
  }
  // Info, and a trip without days, which has only its stays and its hub.
  return <InfoView trip={trip} locale={locale} today={today} heading={!wide} onOpenRow={onOpenRow} credits={credits} />;
}

const noSelect = () => undefined;

/** The A4 plan, the roadbook's: hero, route, the days, then the stays and
 *  the hub, light like all print, whatever view is open on screen (AGENTS.md
 *  rule 8). Before printing only its route map is mounted, hidden, so it has
 *  drawn when the print snapshot comes (ARCHITECTURE.md, Print). */
const PrintPlan = memo(function PrintPlan({ trip, locale, today, printing }: { trip: Trip; locale: Locale; today: string; printing: boolean }) {
  return (
    <div className="retk-print">
      {printing ? <TripHero trip={trip} locale={locale} phase={tripPhase(trip, today)} /> : null}
      <RouteOverview trip={trip} bases={routeStops(trip)} locale={locale} isDark={false} activeStopId={null} onSelect={noSelect} />
      {printing ? (
        <>
          <ItinerarySection trip={trip} locale={locale} planning today={today} activeStopId={null} />
          <LodgingDirectory trip={trip} locale={locale} planning today={today} />
          <PracticalInfo trip={trip} locale={locale} today={today} />
        </>
      ) : null}
    </div>
  );
});
