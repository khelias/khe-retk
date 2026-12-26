import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type * as GeoJSON from 'geojson';
import { ArrowUpRight, ChevronLeft, ChevronRight, Navigation } from 'lucide-react';
import type { Coords, DayCard, PlaceType, TravelMode, Trip } from '@/data/types';
import type { Locale } from '@/lib/locale';
import { paddedDate, t, weekdayDate } from '@/lib/i18n';
import { escapeMarkup } from '@/lib/markup';
import { ACCENT, placeTypeColor, routeStops } from '@/lib/trip-helpers';
import { timeLabel } from '@/lib/trip-resources';
import { placeTypeIcon, placeTypeLabel, placeTypeOrder, placeTypeSvg } from '@/lib/place-symbols';
import { applyBasemapTheme, basemapLocale, basemapStyle, boundsOf, guardBasemap, lineFeature, linesFeature, swapBasemap, toLngLat } from '@/lib/basemap';
import {
  type MapBed,
  type MapPin,
  dayPins,
  dayRoute,
  daySegment,
  directionsUrl,
  frameGroup,
  namesBases,
  hasDayPlaces,
  hasDirections,
  nameSide,
  placeUrl,
  tripBeds,
  tripDrawing,
  tripLine,
  tripPins,
  tripRouteUrl,
} from '@/lib/trip-map';

interface MapSectionProps {
  trip: Trip;
  locale: Locale;
  isDark: boolean;
  activeStopId?: string | null;
  /** ISO date of the day shown, or null for the whole trip. */
  selectedDate?: string | null;
  onSelectDate?: (date: string | null) => void;
}

const ROUTE_COLOR = ACCENT;
const ROUTE_SOURCE = 'trip-route';
const ROUTE_LAYER = 'trip-route-line';
const DAY_SOURCE = 'trip-day';
const DAY_LAYER = 'trip-day-line';
const FLIGHT_SOURCE = 'trip-flights';
const FLIGHT_LAYER = 'trip-flights-line';
const DAY_FLIGHT_SOURCE = 'trip-day-flight';
const DAY_FLIGHT_LAYER = 'trip-day-flight-line';

const FLIGHT_PAINT: maplibregl.LineLayerSpecification['paint'] = { 'line-color': ROUTE_COLOR, 'line-width': 2, 'line-dasharray': [4, 3] };

/** A line layer with its source of the same lifetime: added once, then fed. */
function syncLine(
  instance: maplibregl.Map,
  source: string,
  layer: Omit<maplibregl.LineLayerSpecification, 'type' | 'source'>,
  data: GeoJSON.Feature,
) {
  const existing = instance.getSource<maplibregl.GeoJSONSource>(source);
  if (existing) {
    void existing.setData(data);
    return;
  }
  instance.addSource(source, { type: 'geojson', data });
  instance.addLayer({ ...layer, type: 'line', source });
}

/** Numbered base: the dot plus its always-on label, as one marker element.
 *  The label stands over the dot, or beside it where `side` says. */
function stopElement(index: number, label: string, side?: 'left' | 'right'): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = side ? `mapstop mapstop--${side}` : 'mapstop';
  wrap.innerHTML =
    `<span class="mapstop__label route-tooltip">${String(index + 1).padStart(2, '0')} ${escapeMarkup(label)}</span>` +
    '<span class="mapstop__dot"></span>';
  return wrap;
}

/** Small round symbol marker carrying the place-type glyph (legacy trips). */
function symbolElement(type: PlaceType): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'mapsym-wrap';
  wrap.innerHTML = `<span class="mapsym" style="--c:${placeTypeColor[type]}">${placeTypeSvg[type]}</span>`;
  return wrap;
}

function pinElement(pin: MapPin, number: number | null): HTMLElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `mappin mappin--${pin.kind ?? 'step'}${number === null ? ' mappin--dot' : ''}`;
  if (number !== null) button.textContent = String(number);
  return button;
}

function bedElement(): HTMLElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'mapbed';
  // A bed glyph, drawn inline so the marker carries no network request.
  button.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6M3 14h18M7 10V7h4v3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  return button;
}

/** The tap card: what it is, when, and the two ways out to Google Maps. */
function popupHtml(title: string, meta: string, query: string, locale: Locale, mode?: TravelMode): string {
  const open = t({ et: 'Google Maps', en: 'Google Maps' }, locale);
  const go = t({ et: 'Juhised siia', en: 'Directions' }, locale);
  return (
    `<strong>${escapeMarkup(title)}</strong>` +
    (meta ? `<span class="tt-meta">${escapeMarkup(meta)}</span>` : '') +
    '<span class="tt-links">' +
    `<a href="${escapeMarkup(placeUrl(query))}" target="_blank" rel="noopener">${open} ↗</a>` +
    (!hasDirections(mode) ? '' : `<a href="${escapeMarkup(directionsUrl(undefined, query, [], mode))}" target="_blank" rel="noopener">${go} ↗</a>`) +
    '</span>'
  );
}

/**
 * The route map. For a trip whose steps carry places it is the day plan drawn
 * on the ground: step to a day and the map shows that day's stops in order, its
 * stretch of road and the beds at either end, and hands the whole day to Google
 * Maps as one route. The stepper changes the map only; the page's day index
 * is what scrolls to a day (ADR-003). Every pin opens Google Maps on a tap. Trips from before
 * places existed keep their hand-placed markers.
 */
export function MapSection({
  trip,
  locale,
  isDark,
  activeStopId = null,
  selectedDate = null,
  onSelectDate,
}: MapSectionProps) {
  const node = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const stopMarkers = useRef<Map<string, maplibregl.Marker>>(new Map());
  const dayMarkers = useRef<maplibregl.Marker[]>([]);
  const nextStep = useRef<HTMLButtonElement | null>(null);
  const [said, setSaid] = useState('');
  const popup = useRef<maplibregl.Popup | null>(null);
  // `style.load` fires again after every theme swap, long after the setup
  // effect closed over its arguments. Read the live values through a ref so the
  // re-tint matches the style that just loaded, not the one at mount.
  const theme = useRef({ locale, isDark });
  useEffect(() => { theme.current = { locale, isDark }; });

  const planned = hasDayPlaces(trip);
  const days = useMemo(() => (trip.itinerary ?? []).filter((day) => day.date), [trip]);
  const dayIndex = selectedDate ? (trip.itinerary ?? []).findIndex((day) => day.date === selectedDate) : -1;
  const selectedDay = dayIndex >= 0 ? trip.itinerary?.[dayIndex] : undefined;
  const pins = useMemo(() => (selectedDay ? dayPins(selectedDay) : []), [selectedDay]);
  const route = selectedDay ? dayRoute(trip, selectedDay, dayIndex) : undefined;
  const segment = useMemo(() => (dayIndex >= 0 ? daySegment(trip, dayIndex) : []), [trip, dayIndex]);
  const segmentRef = useRef(segment);
  useEffect(() => { segmentRef.current = segment; });
  const drawing = useMemo(() => tripDrawing(trip), [trip]);

  const stops = routeStops(trip);
  const hasStops = stops.length > 0;
  const places = trip.mapPlaces ?? [];
  // A trip with beds but no places yet (an upcoming plan) still turns to each
  // day: its beds frame it. A trip with a hand list of places keeps the whole map.
  const byDay = planned || (places.length === 0 && tripBeds(trip).length > 0);
  const legendTypes = placeTypeOrder.filter(
    (type) => (hasStops ? type !== 'base' : true) && places.some((place) => place.type === type),
  );

  /** Draw (or redraw after a style swap) the route line, the flights and the day's stretch. */
  const syncLines = (instance: maplibregl.Map) => {
    const { pieces, jumps, road } = drawing;
    if (!pieces.some((piece) => piece.length > 1)) return;
    const highlighted = segmentRef.current.length > 1;
    if (!instance.getSource(ROUTE_SOURCE)) {
      instance.addSource(ROUTE_SOURCE, { type: 'geojson', data: linesFeature(pieces) });
      instance.addLayer({
        id: ROUTE_LAYER,
        type: 'line',
        source: ROUTE_SOURCE,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': ROUTE_COLOR, 'line-width': 4, 'line-opacity': 0.9, ...(road ? {} : { 'line-dasharray': [1, 2] }) },
      });
    }
    // A day fades the road behind its own stretch; without a road there is none.
    const faded = road && Boolean(selectedDate);
    instance.setPaintProperty(ROUTE_LAYER, 'line-opacity', faded ? 0.3 : 0.9);
    instance.setPaintProperty(ROUTE_LAYER, 'line-width', faded ? 3 : 4);
    syncLine(
      instance,
      DAY_SOURCE,
      { id: DAY_LAYER, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ROUTE_COLOR, 'line-width': 6, 'line-opacity': 1 } },
      lineFeature(highlighted ? segmentRef.current : []),
    );
    if (jumps.length === 0) return;
    // Flights and boat crossings are thin and dashed; a day fades the others, as it does the road.
    if (!instance.getSource(FLIGHT_SOURCE)) {
      syncLine(instance, FLIGHT_SOURCE, { id: FLIGHT_LAYER, paint: FLIGHT_PAINT }, linesFeature(jumps.map((jump) => jump.line)));
    }
    instance.setPaintProperty(FLIGHT_LAYER, 'line-opacity', selectedDate ? 0.3 : 0.9);
    const own = jumps.filter((jump) => jump.date === selectedDate);
    syncLine(instance, DAY_FLIGHT_SOURCE, { id: DAY_FLIGHT_LAYER, paint: FLIGHT_PAINT }, linesFeature(own.map((jump) => jump.line)));
  };
  const syncLinesRef = useRef(syncLines);
  useEffect(() => { syncLinesRef.current = syncLines; });

  // The map itself: basemap, controls, the numbered bases. Built once per trip.
  useEffect(() => {
    if (!node.current || map.current) return;
    const line = tripLine(trip).coords.map(toLngLat);
    if (line.length === 0) return;
    const named = namesBases(tripDrawing(trip));
    const instance = new maplibregl.Map({
      container: node.current,
      style: basemapStyle(isDark),
      attributionControl: { compact: true },
      locale: basemapLocale(locale),
      center: line[0],
      zoom: 5,
      // One finger scrolls the page on a phone and a bare wheel scrolls it on a
      // desktop; the map takes two fingers or ctrl. A roadbook is read by
      // scrolling, and a map that swallows the scroll traps the reader in it.
      cooperativeGestures: true,
      // Printing re-rasterises the canvas, and by then WebGL has thrown its
      // drawing buffer away: the map comes out blank in the PDF while the HTML
      // markers still draw. Keeping the buffer costs a little memory on a map
      // that renders once and then only pans.
      canvasContextAttributes: { preserveDrawingBuffer: true },
      // Beside the days the map is a narrow column, and print scales that
      // canvas up to the sheet; at twice the density it stays sharp there.
      pixelRatio: Math.max(window.devicePixelRatio, 2),
      // The stage observer below resizes the canvas, and skips while printing.
      // MapLibre's own observer does not skip: under print media the stage
      // grows by 1/zoom, the canvas is redrawn at that width, and the sheet
      // gets its stale western half.
      trackResize: false,
    });
    map.current = instance;
    guardBasemap(instance, theme.current.isDark);
    popup.current = new maplibregl.Popup({ closeButton: true, closeOnClick: true, offset: 16, className: 'route-popup', maxWidth: '260px' });
    instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');

    // Re-applied on every style load, so a light/dark swap keeps both the KHE
    // tint and the lines that `setStyle` would otherwise drop.
    instance.on('style.load', () => {
      applyBasemapTheme(instance, theme.current.locale, theme.current.isDark);
      syncLinesRef.current(instance);
    });

    const markers = stopMarkers.current;
    markers.clear();
    const bases = routeStops(trip);
    bases.forEach((stop, index) => {
      // Where the bases can sit on top of each other, their names part.
      const side = named ? nameSide(stop, bases) : undefined;
      const marker = new maplibregl.Marker({ element: stopElement(index, t(stop.shortName, locale), side) })
        .setLngLat(toLngLat(stop.coords))
        .addTo(instance);
      markers.set(stop.id, marker);
    });

    // Legacy trips: their hand-placed markers, labelled on hover.
    if (!hasDayPlaces(trip)) {
      const labelPlaces = markers.size === 0;
      (trip.mapPlaces ?? []).forEach((place) => {
        if (!labelPlaces && place.type === 'base') return;
        const lngLat = toLngLat(place.coords);
        if (labelPlaces) {
          const element = document.createElement('div');
          element.className = 'mapstop';
          element.innerHTML =
            `<span class="mapstop__label route-tooltip">${escapeMarkup(t(place.shortTitle, locale))}</span>` +
            `<span class="mapsym" style="--c:${placeTypeColor[place.type]}">${placeTypeSvg[place.type]}</span>`;
          new maplibregl.Marker({ element }).setLngLat(lngLat).addTo(instance);
          return;
        }
        const element = symbolElement(place.type);
        new maplibregl.Marker({ element }).setLngLat(lngLat).addTo(instance);
        element.addEventListener('click', () => {
          popup.current
            ?.setLngLat(lngLat)
            .setHTML(`<strong>${escapeMarkup(t(place.title, locale))}</strong><span class="tt-meta">${escapeMarkup(place.day)}</span>`)
            .addTo(instance);
        });
      });
    }

    // Keep the canvas matched to the stage, and publish the stage's on-screen
    // size so the print stylesheet can scale the map to the sheet. See
    // the `.map-stage` rule in the print block. Never measured under print:
    // the print rule derives `zoom` from this number, which would loop.
    const stage = node.current;
    const printing = window.matchMedia('print');
    let framed = false;
    const onStageResize = () => {
      if (printing.matches) return;
      // MapLibre sizes its canvas once, at construction, and the lazy chunk can
      // mount before its column is laid out. Framing on that first tiny size
      // shows the whole continent, so frame again once the stage has a real
      // width, and only then.
      instance.resize();
      stage.style.setProperty('--map-px-w', String(Math.round(stage.clientWidth)));
      stage.style.setProperty('--map-px-h', String(Math.round(stage.clientHeight)));
      if (!framed && stage.clientWidth > 200) {
        framed = true;
        stage.dispatchEvent(new Event('mapframe'));
      }
    };
    onStageResize();
    const observer = new ResizeObserver(onStageResize);
    observer.observe(stage);

    return () => {
      observer.disconnect();
      popup.current?.remove();
      instance.remove();
      map.current = null;
      markers.clear();
    };
    // `isDark` only picks the initial style here; the swap effect below handles
    // later theme changes without tearing the map down.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip, locale]);

  // Swap the basemap when the site theme flips, without rebuilding the map.
  useEffect(() => {
    if (map.current) swapBasemap(map.current, isDark);
  }, [isDark]);

  // What the map shows: the whole trip, or one day with its pins numbered.
  useEffect(() => {
    const instance = map.current;
    const stage = node.current;
    if (!instance || !stage) return;
    dayMarkers.current.forEach((marker) => marker.remove());
    dayMarkers.current = [];
    popup.current?.remove();
    if (instance.isStyleLoaded()) syncLinesRef.current(instance);

    const add = (element: HTMLElement, coords: Coords, html: string) => {
      const lngLat = toLngLat(coords);
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        popup.current?.setLngLat(lngLat).setHTML(html).addTo(instance);
      });
      dayMarkers.current.push(new maplibregl.Marker({ element }).setLngLat(lngLat).addTo(instance));
    };
    const bedHtml = (bed: MapBed) =>
      popupHtml(t(bed.name, locale), t({ et: 'Ööbimine', en: 'Overnight' }, locale), bed.query, locale);

    let frame: readonly Coords[] = [];
    if (byDay && selectedDay) {
      stopMarkers.current.forEach((marker) => { marker.getElement().classList.add('is-muted'); });
      const beds = tripBeds(trip).filter((bed) =>
        bed.days.includes(selectedDay.date ?? '') || (dayIndex > 0 && bed.days.includes(trip.itinerary?.[dayIndex - 1]?.date ?? '')),
      );
      beds.forEach((bed) => { add(bedElement(), bed.coords, bedHtml(bed)); });
      pins.forEach((pin, i) => {
        const meta = [paddedDate(pin.date), timeLabel(pin, locale)].filter(Boolean).join(' · ');
        add(pinElement(pin, i + 1), pin.coords, popupHtml(t(pin.label, locale), meta, pin.query, locale, pin.mode));
      });
      frame = [...pins.map((pin) => pin.coords), ...beds.map((bed) => bed.coords), ...segment];
    } else {
      stopMarkers.current.forEach((marker) => { marker.getElement().classList.remove('is-muted'); });
      if (planned) {
        tripPins(trip)
          .filter((pin) => pin.kind === 'primary')
          .forEach((pin) => {
            const meta = `${paddedDate(pin.date)} · ${timeLabel(pin, locale)}`;
            add(pinElement(pin, null), pin.coords, popupHtml(t(pin.label, locale), meta, pin.query, locale, pin.mode));
          });
      }
      const whole = [...tripLine(trip).coords, ...stops.map((stop) => stop.coords), ...places.map((place) => place.coords)];
      frame = frameGroup(trip)?.coords ?? whole;
    }

    // A day with no bed and no place of its own shows the whole trip.
    if (frame.length === 0) frame = [...tripLine(trip).coords, ...stops.map((stop) => stop.coords)];
    const fit = () => {
      const bounds = boundsOf(frame.map((c) => toLngLat(c)));
      if (bounds) instance.fitBounds(bounds, { padding: 56, maxZoom: 13, animate: false });
    };
    if (stage.clientWidth > 200) fit();
    stage.addEventListener('mapframe', fit);
    return () => { stage.removeEventListener('mapframe', fit); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip, locale, selectedDate]);

  // Highlight and pan to the base picked from the bases register.
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    stopMarkers.current.forEach((marker, id) => {
      marker.getElement().classList.toggle('is-active', id === activeStopId);
    });
    if (activeStopId && !selectedDate) {
      const marker = stopMarkers.current.get(activeStopId);
      if (marker) instance.easeTo({ center: marker.getLngLat(), duration: 450 });
    }
  }, [activeStopId, selectedDate]);

  const { coords: drawn, road } = tripLine(trip);
  if (drawn.length === 0) return null;
  const tripUrl = planned ? tripRouteUrl(trip) : undefined;
  // The stepper runs whole trip, first day, ..., last day. Its ends stay
  // focusable (`aria-disabled`), so a press that reaches one keeps the focus.
  const step = selectedDate ? days.findIndex((day) => day.date === selectedDate) + 1 : 0;
  const wholeTrip = t({ et: 'Kogu reis', en: 'Whole trip' }, locale);
  const nameOf = (day: DayCard | undefined) =>
    day?.date ? `${weekdayDate(day.date, locale)} ${t(day.title, locale)}` : wholeTrip;
  const stepTo = (next: number) => {
    if (next < 0 || next > days.length) return;
    const day = days[next - 1];
    // Said for a press only: beside the days the map changes day by itself as
    // the page is read, and announcing that would talk over the reading.
    setSaid(nameOf(day));
    onSelectDate?.(day?.date ?? null);
  };

  return (
    <div className="mapcard" role="group" aria-label={t({ et: 'Marsruudikaart', en: 'Route map' }, locale)}>
      {byDay && onSelectDate ? (
        <div className="mapstep" role="group" aria-label={t({ et: 'Päev kaardil', en: 'Day on the map' }, locale)}>
          <button
            type="button"
            className="iconbtn mapstep__btn"
            aria-label={t({ et: 'Eelmine päev', en: 'Previous day' }, locale)}
            aria-disabled={step === 0}
            onClick={() => { stepTo(step - 1); }}
          >
            <ChevronLeft className="icon" aria-hidden="true" />
          </button>
          <p className="mapstep__label">
            {selectedDay?.date ? (
              <>
                <span className="mapstep__date">{weekdayDate(selectedDay.date, locale)}</span>
                {t(selectedDay.title, locale)}
              </>
            ) : (
              wholeTrip
            )}
          </p>
          <button
            type="button"
            className="iconbtn mapstep__btn"
            aria-label={t({ et: 'Järgmine päev', en: 'Next day' }, locale)}
            aria-disabled={step >= days.length}
            ref={nextStep}
            onClick={() => { stepTo(step + 1); }}
          >
            <ChevronRight className="icon" aria-hidden="true" />
          </button>
          {selectedDay ? (
            <button
              type="button"
              className="mapstep__all"
              onClick={() => {
                stepTo(0);
                // This button goes with the day; the focus moves on, not out.
                nextStep.current?.focus();
              }}
            >
              {wholeTrip}
            </button>
          ) : null}
          <span className="visually-hidden" aria-live="polite">{said}</span>
        </div>
      ) : null}

      <div ref={node} className="map-stage" />

      {planned ? (
        <div className={`mapday ${selectedDay ? 'mapday--day' : ''}`}>
          {selectedDay ? (
            <>
              {pins.length > 0 ? (
                // A legend for the numbered pins, not a second schedule: the
                // day's times and its steps without a place live in the plan.
                <p className="mapday__legend">{t({ et: 'Kohad kaardil', en: 'Places on the map' }, locale)}</p>
              ) : null}
              {pins.length > 0 ? (
                <ol className="mapday__list">
                  {pins.map((pin, i) => (
                    <li key={pin.id} className={pin.kind === 'optional' ? 'is-optional' : undefined}>
                      <span className={`mappin mappin--${pin.kind ?? 'step'} mappin--static`}>{i + 1}</span>
                      <a href={placeUrl(pin.query)} target="_blank" rel="noopener">
                        {pin.kind === 'optional' ? (
                          <span className="mapday__opt">{t({ et: 'Valikuline: ', en: 'Optional: ' }, locale)}</span>
                        ) : null}
                        {t(pin.label, locale)}
                        <ArrowUpRight className="mapday__arrow" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mapday__empty">{t({ et: 'Sellel päeval kaardil peatusi ei ole.', en: 'No stops on the map this day.' }, locale)}</p>
              )}
              {route ? (
                <a className="mapaction mapaction--primary" href={route.url} target="_blank" rel="noopener">
                  <Navigation className="icon" aria-hidden="true" />
                  {t({ et: 'Ava päeva sõit Google Mapsis', en: 'Open the day’s drive in Google Maps' }, locale)}
                </a>
              ) : null}
            </>
          ) : (
            <>
              <div className="mapday__actions">
                {tripUrl ? (
                  <a className="mapaction mapaction--primary" href={tripUrl} target="_blank" rel="noopener">
                    <Navigation className="icon" aria-hidden="true" />
                    {t({ et: 'Kogu reis Google Mapsis', en: 'Whole trip in Google Maps' }, locale)}
                  </a>
                ) : null}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="maplegend" aria-label={t({ et: 'Tingmärgid', en: 'Map key' }, locale)}>
          {road ? (
            <span className="maplegend__item">
              <i className="swatch swatch--line" style={{ background: ROUTE_COLOR }} />
              {t({ et: 'Sõidumarsruut', en: 'Driving route' }, locale)}
            </span>
          ) : null}
          {hasStops ? (
            <span className="maplegend__item">
              <i className="swatch swatch--num" />
              {t({ et: 'Ööbimispaigad', en: 'Bases' }, locale)}
            </span>
          ) : null}
          {legendTypes.map((type) => {
            const Icon = placeTypeIcon[type];
            return (
              <span className="maplegend__item" key={type}>
                <i className="swatch swatch--sym" style={{ background: placeTypeColor[type] }}>
                  <Icon size={12} color="#ffffff" strokeWidth={2.5} />
                </i>
                {t(placeTypeLabel[type], locale)}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
