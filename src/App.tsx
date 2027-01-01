import { Suspense, use, useEffect, useMemo, useState } from 'react';
import { wireRoomsMenu } from '@khelias/ui/back';
import { SiteHeader, useThemeOverride } from '@khelias/ui/react';
import { roomHref } from '@khelias/ui/rooms';
import { chromeCopy, supportedLocales, type Locale } from '@/lib/locale';
import { t } from '@/lib/i18n';
import { routeLocale, routePath, routeSlug } from '@/lib/trip-helpers';
import { themeStorageKey } from '@/lib/theme';
import { APP_NAME } from '@/lib/app-name';
import { buildMode } from '@/lib/build-mode';
import { clearSignInParam, signInHref, signInOffered } from '@/lib/sign-in';
import { loadTrips } from '@/data/trips';
import { loadPhotoPicks, withTripPhotos } from '@/data/photos';
import type { Trip } from '@/data/types';
import { DEMO_CODE_HREF, DEMO_DATE_LINE, DEMO_LANGUAGE_NOTE, DEMO_NOTE, demoLinkHref } from '@/data/demo-copy';
import type { AtlasNav } from '@/components/AtlasLink';
import { RetkTrip } from '@/retk/RetkTrip';
import { Memory } from '@/retk/MemoryPage';
import { tripColorStyle } from '@/retk/colors';
import { Shelf } from '@/retk/Shelf';
import { dayIdFromHash, parseTripRoute, planPath, planRoute, tripPath } from '@/retk/routes';

/** A share link that is the whole plan (ADR-017): the trip page itself, at the
 *  views' own addresses, in place of the look-back. */
const sharePlan = buildMode === 'share' && import.meta.env.VITE_SHARE_PLAN === '1';

// Only the atlas has a worker to open the saved trips when Access turns a page load away.
const offerSignIn = buildMode === 'atlas' && signInOffered();
if (buildMode === 'atlas') clearSignInParam();

const HEADER_LOCALES = supportedLocales.map((code) => ({ code, label: code.toUpperCase() }));

// Kick off the data load once, at module init: the bundled trips and TREK's. A stable
// promise is required for React's `use()` in TripApp below.
const tripsPromise = loadTrips();
const photosPromise = loadPhotoPicks();

/** The slug to start on. In the demo a path that names none of its trips goes
 *  home, and the address bar says so. */
function initialSlug(trips: readonly Pick<Trip, 'id' | 'itinerary'>[]): string {
  const slug = routeSlug();
  // An old `/<trip>#day-…` link in the atlas lands on that day's view.
  const route = buildMode === 'atlas' ? parseTripRoute(slug) : null;
  if (route?.view === 'start') {
    const days = trips.find((trip) => trip.id === route.slug)?.itinerary ?? [];
    const dayId = dayIdFromHash(window.location.hash, days);
    if (dayId) {
      const path = tripPath(route.slug, 'day', dayId);
      window.history.replaceState({}, '', `${routePath(path)}${window.location.search}`);
      return path;
    }
  }
  if (buildMode !== 'demo' || slug === '' || trips.some((trip) => trip.id === parseTripRoute(slug)?.slug)) return slug;
  window.history.replaceState({}, '', `${routePath('')}${window.location.search}${window.location.hash}`);
  return '';
}

function TripApp() {
  const { trips: loaded } = use(tripsPromise);
  const photos = use(photosPromise);
  const trips = useMemo(
    () => loaded.map((trip) => withTripPhotos(trip, photos.get(trip.id))),
    [loaded, photos],
  );
  const [slug, setSlug] = useState<string>(() => initialSlug(trips));
  const [locale, setLocale] = useState<Locale>(routeLocale);
  // The system setting, unless the header toggle has overridden it.
  const { dark: isDark, toggle: toggleTheme } = useThemeOverride(themeStorageKey(buildMode === 'demo'));

  // A shared document holds exactly one trip, and the path it is served under
  // is the slug, not the trip id - so there is nothing to look up.
  // In the atlas and the demo a trip's views are sub-paths of it (ADR-015,
  // ADR-018), and in a plan share they sit right under its base; a look-back
  // share is one page.
  const route = sharePlan && trips[0]
    ? planRoute(trips[0].id, slug)
    : buildMode === 'share' ? null : parseTripRoute(slug);
  const tripId = route ? route.slug : slug;
  const activeTrip = buildMode === 'share' ? (trips[0] ?? null) : (trips.find((trip) => trip.id === tripId) ?? null);
  const copy = chromeCopy[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    window.localStorage.setItem('khe-trips-locale', locale);
  }, [locale]);

  useEffect(() => {
    document.title = activeTrip ? `${t(activeTrip.title, locale)} · ${APP_NAME}` : `${APP_NAME} · KHE`;
  }, [activeTrip, locale]);

  // Keep state in sync with browser Back/Forward navigation.
  useEffect(() => {
    const onPopState = () => {
      setSlug(routeSlug());
      setLocale(routeLocale());
    };
    window.addEventListener('popstate', onPopState);
    return () => { window.removeEventListener('popstate', onPopState); };
  }, []);

  function changeLocale(next: Locale) {
    setLocale(next);
    const url = new URL(window.location.href);
    url.searchParams.set('lang', next);
    // The entry's own state stays: an open step on the trip page is one.
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }

  // One address per page, for a link's href and for the history entry a plain
  // click pushes. It names no day: a day's anchor belongs to the trip left.
  const hrefOf = (target: string) => `${routePath(target)}?lang=${locale}`;
  function navigate(nextSlug: string) {
    setSlug(nextSlug);
    // The new entry first, so the one left keeps its place for Back. Then to
    // the top at once: the links to another trip are at the end of a long
    // page, and a smooth scroll would run back up through the whole new one.
    window.history.pushState({}, '', hrefOf(nextSlug));
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  const atlas: AtlasNav = { href: hrefOf, go: navigate };
  // The trip page links `<trip>/<view>`, which a plan share writes without the id.
  const pageNav: AtlasNav = sharePlan
    ? { href: (target) => hrefOf(planPath(target)), go: (target) => { navigate(planPath(target)); } }
    : atlas;

  const signInLine = offerSignIn ? (
    <p className="signin-line">
      {t({ et: 'Need on sellesse seadmesse salvestatud reisid.', en: 'These are the trips saved on this device.' }, locale)}{' '}
      <a href={signInHref()}>{t({ et: 'Logi sisse', en: 'Sign in' }, locale)}</a>
    </p>
  ) : null;

  // The atlas home is the shelf, in the atlas's own header (ADR-016, estate
  // ADR-035 point 15); an address no trip has lands there too.
  if (buildMode === 'atlas' && !activeTrip) {
    return (
      <Shelf
        trips={trips}
        locale={locale}
        nav={atlas}
        header={{ isDark, onLocaleChange: changeLocale, onToggleTheme: toggleTheme }}
        notice={signInLine}
        photos={photos}
      />
    );
  }

  // A plan share's base is the same shelf with its one cover (ADR-017 point 2).
  if (sharePlan && !route) {
    return (
      <Shelf
        trips={trips.slice(0, 1)}
        locale={locale}
        nav={pageNav}
        header={{ isDark, onLocaleChange: changeLocale, onToggleTheme: toggleTheme }}
        photos={photos}
      />
    );
  }

  // The retk trip page draws its own header and nav (estate ADR-035 point 15).
  if (route && activeTrip) {
    return (
      <RetkTrip
        key={activeTrip.id}
        trip={activeTrip}
        view={route.view}
        dayId={route.dayId}
        locale={locale}
        isDark={isDark}
        nav={pageNav}
        onLocaleChange={changeLocale}
        onToggleTheme={toggleTheme}
        notice={signInLine}
        photos={photos.get(activeTrip.id)}
      />
    );
  }

  return (
    <main className="trip-app">
      <SiteHeader
        brand={{ href: roomHref('home', locale), label: copy.siteHomeAria }}
        // In the atlas, the trips room leads to the atlas's own root; a share page and
        // the demo lead it to the public demo, the package's address.
        rooms={{
          current: 'trips',
          locale,
          currentHref: buildMode === 'atlas' ? hrefOf('') : undefined,
        }}
        // The app's name; a link here would only load the page again.
        context={{ title: 'Retk' }}
        locales={HEADER_LOCALES}
        activeLocale={locale}
        languageLabel={copy.languageLabel}
        onLocaleChange={changeLocale}
        themeToggle={{ label: t({ et: 'Tume teema', en: 'Dark theme' }, locale), dark: isDark, onToggle: toggleTheme }}
        code={buildMode === 'demo' ? { href: DEMO_CODE_HREF } : undefined}
        demo={buildMode === 'demo' ? { note: t(DEMO_NOTE, locale), href: demoLinkHref(locale) } : undefined}
      />
      <RoomsMenuBack />

      {signInLine}

      {activeTrip ? (
        // A look-back share's one page, in the family frame (ADR-015).
        <div className="retk retk--framed" style={tripColorStyle(activeTrip.color)}>
          <Memory key={activeTrip.id} trip={activeTrip} locale={locale} />
        </div>
      ) : (
        // The demo's home: the shelf in the family frame.
        <Shelf trips={trips} locale={locale} nav={atlas} photos={photos} endNote={buildMode === 'demo' ? t(DEMO_DATE_LINE, locale) : undefined} codeHref={buildMode === 'demo' ? DEMO_CODE_HREF : undefined} topNote={buildMode === 'demo' && locale === 'en' ? DEMO_LANGUAGE_NOTE : undefined} />
      )}
    </main>
  );
}

/** The phone's "Back" closes the header's rooms menu; beside the header, which an open trip has none of. */
function RoomsMenuBack() {
  useEffect(() => wireRoomsMenu(), []);
  return null;
}

export default function App() {
  return (
    <Suspense fallback={<main className="trip-app" aria-busy="true" />}>
      <TripApp />
    </Suspense>
  );
}
