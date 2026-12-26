import { useContext, useEffect, useMemo, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import type * as GeoJSON from 'geojson';
import type { Coords, DayEvent, Stop, Trip } from '@/data/types';
import type { Locale } from '@/lib/locale';
import { t } from '@/lib/i18n';
import { escapeMarkup } from '@/lib/markup';
import { distanceKm } from '@/lib/geo';
import { routeStops } from '@/lib/trip-helpers';
import { markGlyph } from '@/lib/place-symbols';
import {
  namesBases,
  nameSide,
  scopeBases,
  scopeFrame,
  scopeLines,
  scopeMarks,
  tripBoats,
  tripDrawing,
  type LineKind,
  type MapScope,
  type PlaceMark,
} from '@/lib/trip-map';
import { baseStays } from '@/lib/trip-resources';
import { OpenStay } from './open-stay';
import { applyBasemapTheme, basemapLocale, basemapStyle, boundsOf, guardBasemap, linesFeature, swapBasemap, toLngLat } from '@/lib/basemap';

/** The lines, bottom first: the legs go under the road. */
const LINES: readonly LineKind[] = ['rest', 'flights', 'boats', 'past', 'ahead', 'day', 'today'];
const NAMES = 'retk-names';
const TAKEN = 'retk-taken';
/** Invisible images that reserve room: a square scaled to a mark, and the box
 *  a base's name takes beside its pin (its 22px half, the gap and the name). */
const BLANK = { id: 'retk-blank', width: 8, height: 8 };
const LABEL = { id: 'retk-label', width: 128, height: 32 };

/** Airports nearer than this to another airport or a base would cover it; on
 *  the whole way a continent is a hand wide, so the reach is longer. */
const CROWDED_KM = 120;
const CROWDED_KM_FAR = 1000;
/** Two nearer than this share a city, and part to the sides. */
const SAME_CITY_KM = 50;

/** A line's dash and width say what it is; only today's has the trip colour. */
function linePaint(token: (name: string) => string): Record<LineKind, maplibregl.LineLayerSpecification['paint']> {
  const ink = token('--retk-ink');
  const quiet = token('--retk-ink-2');
  return {
    rest: { 'line-color': quiet, 'line-width': 2.5, 'line-opacity': 0.4 },
    flights: { 'line-color': quiet, 'line-width': 2, 'line-dasharray': [4, 3] },
    boats: { 'line-color': ink, 'line-width': 1.75, 'line-dasharray': [5, 2, 1, 2] },
    past: { 'line-color': ink, 'line-width': 3.5 },
    ahead: { 'line-color': quiet, 'line-width': 3, 'line-dasharray': [1, 2] },
    day: { 'line-color': ink, 'line-width': 5 },
    today: { 'line-color': token('--retk-trip'), 'line-width': 6 },
  };
}

/** A base on the map: its photo in a ring, or a dot without one or when it does
 *  not load. Lazy, so a pin the view hides loads no photo. It opens its stay. */
function pinElement(photo: string | undefined, open?: () => void): HTMLElement {
  const pin = document.createElement(open ? 'button' : 'div');
  if (pin instanceof HTMLButtonElement) pin.type = 'button';
  if (open) {
    pin.addEventListener('click', () => {
      // MapLibre keeps a press on a marker from focusing it.
      pin.focus({ preventScroll: true });
      open();
    });
  }
  const dot = '<span class="retk-pin__dot"></span>';
  pin.className = 'retk-pin';
  pin.innerHTML = photo
    ? `<img loading="lazy" src="${escapeMarkup(photo)}" alt="" decoding="async">`
    : dot;
  pin.querySelector('img')?.addEventListener('error', (failed) => { (failed.currentTarget as Element).outerHTML = dot; });
  return pin;
}

/** A place on the map: its kind as a glyph, an airport with its code. It
 *  opens its step, or the one it covers; a port alone is only a mark. */
function spotElement(mark: PlaceMark, locale: Locale, today: string, open?: (event: DayEvent) => void): HTMLElement {
  const { event, kind } = mark;
  const opens = event ?? mark.covers;
  const element = document.createElement(opens && open ? 'button' : 'div');
  if (element instanceof HTMLButtonElement) element.type = 'button';
  element.className = [
    'retk-spot',
    `retk-spot--${kind}`,
    event?.kind === 'primary' ? 'is-lead' : '',
    event?.kind === 'optional' ? 'is-optional' : '',
    mark.dates.includes(today) ? 'is-today' : '',
  ].filter(Boolean).join(' ');
  const name = t(mark.name, locale);
  const label = opens ? t(opens.label, locale) : name;
  element.title = name;
  element.setAttribute('aria-label', label === name ? name : `${name}: ${label}`);
  if (opens) {
    element.dataset.step = opens.id;
    if (open) element.addEventListener('click', () => { open(opens); });
  }
  const glyph = kind === 'dot' ? '' : markGlyph[kind];
  const code = kind === 'plane' ? `<span>${escapeMarkup(name)}</span>` : '';
  element.innerHTML = `<span class="retk-spot__face">${glyph}${code}</span>`;
  return element;
}

/** Where an airport's mark stands: on its point, or moved off the nearest
 *  other airport or base it would cover, to the side within one city and else
 *  above or below. */
function planeAnchor(mark: PlaceMark, others: readonly Coords[], reach: number): maplibregl.PositionAnchor {
  const near = others
    .map((coords) => ({ coords, km: distanceKm(mark.coords, coords) }))
    .filter(({ km }) => km > 0.5 && km < reach)
    .sort((a, b) => a.km - b.km)[0];
  if (!near) return 'center';
  if (near.km < SAME_CITY_KM) return mark.coords[1] >= near.coords[1] ? 'left' : 'right';
  return mark.coords[0] >= near.coords[0] ? 'bottom' : 'top';
}

const point = (coords: Coords, properties: Record<string, string | number>): GeoJSON.Feature => ({
  type: 'Feature',
  properties,
  geometry: { type: 'Point', coordinates: toLngLat(coords) },
});

const collection = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });

/** The names beside the marks. An airport's code is on its mark. */
function nameFeatures(marks: readonly PlaceMark[], locale: Locale): GeoJSON.FeatureCollection {
  return collection(
    marks
      .filter((mark) => mark.kind !== 'plane')
      .map((mark) => point(mark.coords, { name: t(mark.name, locale), order: mark.event?.kind === 'primary' ? 0 : mark.event?.kind === 'optional' ? 2 : 1 })),
  );
}

/** Where the pins, their names and the marks stand, so no place's name is
 *  drawn under one. `sides` is empty where the pins go unnamed. */
function takenFeatures(
  marks: readonly PlaceMark[],
  bases: readonly Stop[],
  sides: ReadonlyMap<string, 'left' | 'right'>,
): GeoJSON.FeatureCollection {
  const box = (coords: Coords, px: number) => point(coords, { image: BLANK.id, size: px / BLANK.width, anchor: 'center' });
  return collection([
    ...bases.map((base) => box(base.coords, 36)),
    ...bases.flatMap((base) => {
      const side = sides.get(base.id);
      return side ? [point(base.coords, { image: LABEL.id, size: 1, anchor: side === 'right' ? 'left' : 'right' })] : [];
    }),
    ...marks.map((mark) => box(mark.coords, mark.kind === 'dot' ? 14 : mark.kind === 'plane' ? 28 : 22)),
  ]);
}

/** The names as a symbol layer, so one that would collide drops, in the
 *  basemap's own font. The plain map shown offline has no glyphs and gets no
 *  names. */
function addNames(
  map: maplibregl.Map,
  token: (name: string) => string,
  names: GeoJSON.FeatureCollection,
  taken: GeoJSON.FeatureCollection,
) {
  const style = map.getStyle();
  if (!style.glyphs) return;
  const font = style.layers
    .map((layer) => (layer.type === 'symbol' ? layer.layout?.['text-font'] : undefined))
    .find((value): value is string[] => Array.isArray(value) && value.every((part) => typeof part === 'string' && !part.includes('Italic')));
  if (!font) return;
  map.addSource(NAMES, { type: 'geojson', data: names });
  map.addLayer({
    id: NAMES,
    type: 'symbol',
    source: NAMES,
    layout: {
      'text-field': ['get', 'name'],
      'text-font': font,
      'text-size': 12.5,
      'text-max-width': 8,
      // Zoomed out to a whole country, more room around a name, so a crowded
      // stretch keeps a few rather than all.
      'text-padding': ['step', ['zoom'], 5, 7, 2],
      'text-variable-anchor': ['left', 'right', 'top', 'bottom', 'bottom-right', 'bottom-left', 'top-right', 'top-left'],
      'text-radial-offset': 1.1,
      'text-justify': 'auto',
      'symbol-sort-key': ['get', 'order'],
    },
    paint: { 'text-color': token('--retk-ink'), 'text-halo-color': token('--retk-ground'), 'text-halo-width': 2 },
  });
  for (const { id, width, height } of [BLANK, LABEL]) {
    if (!map.hasImage(id)) map.addImage(id, { width, height, data: new Uint8Array(width * height * 4) });
  }
  // Placed before the layers under it, so it claims its room first.
  map.addSource(TAKEN, { type: 'geojson', data: taken });
  map.addLayer({
    id: TAKEN,
    type: 'symbol',
    source: TAKEN,
    layout: {
      'icon-image': ['get', 'image'],
      'icon-size': ['get', 'size'],
      'icon-anchor': ['get', 'anchor'],
      'icon-padding': 0,
      'icon-allow-overlap': true,
    },
  });
}

/** `covered` is what lies over the top of the map: the toggle between views.
 *  `ported` is a day that flies between its ports. */
function fitOptions(scope: MapScope, road: boolean, travels: boolean, covered: number, ported: boolean): maplibregl.FitBoundsOptions {
  const top = (room: number) => room + covered;
  // Its far end is a base, whose name stands beside it.
  if (ported) return { padding: { top: 48, bottom: 64, left: 56, right: 144 } };
  // A name stands to the right of its mark, so the right edge keeps room for it.
  if (scope.kind === 'day') return { padding: { top: 48, bottom: 56, left: 72, right: 96 }, maxZoom: 13 };
  if (scope.kind === 'base') return { padding: { top: top(48), bottom: 48, left: 48, right: 48 }, maxZoom: 13 };
  // A flight spans the map's height: its ends clear the attribution too.
  if (scope.kind === 'journey' || travels) {
    return { padding: { top: top(40), bottom: 80, left: 56, right: 80 } };
  }
  // The names beside the marks and pins need room, more on the right where
  // the longer one goes, and one base alone is not a street.
  return road
    ? { padding: { top: top(40), bottom: 56, left: 48, right: 64 } }
    : { padding: { top: top(56), bottom: 56, left: 96, right: 144 }, maxZoom: 10 };
}

interface TripMapProps {
  trip: Trip;
  locale: Locale;
  isDark: boolean;
  today: string;
  scope: MapScope;
  /** What a screen reader calls the map. */
  label: string;
  className: string;
  /** The height over the map's top that something else covers, in px. */
  covered?: number;
  /** A step's mark opens its sheet, as its row does. */
  onOpenStep?: (event: DayEvent) => void;
}

/**
 * The trip's map, the one both Kaart and a day draw: the basemap, the road (or
 * without one a dashed line from base to base), each flight as a thin dashed
 * line, each boat trip that says where it starts as a dash-dot one, the bases
 * as pins with their photo, and every place as a mark that says what it is,
 * named where there is room. What is on it and what it frames is its `scope`
 * (`scopeLines`, `scopeMarks`, `scopeFrame`). A day's map takes two fingers,
 * so one scrolls the page. Tiles, attribution and the offline tile cache are
 * the basemap module's, as on every map (AGENTS.md rule 7).
 */
export function TripMap({ trip, locale, isDark, today, scope, label, className, covered = 0, onOpenStep }: TripMapProps) {
  const node = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);
  // A new object with the same view must not move the map again.
  const key = JSON.stringify(scope);
  const view = useMemo(() => JSON.parse(key) as MapScope, [key]);
  const lines = useMemo(() => scopeLines(trip, today, view), [trip, today, view]);
  const marks = useMemo(() => scopeMarks(trip, view), [trip, view]);
  const drawing = useMemo(() => tripDrawing(trip), [trip]);
  const bases = useMemo(() => scopeBases(trip, view), [trip, view]);
  // The side of each pin its name stands on, where the map names them.
  const sides = useMemo(() => {
    const stops = routeStops(trip);
    return new Map(namesBases(drawing) ? stops.map((stop) => [stop.id, nameSide(stop, stops)]) : []);
  }, [trip, drawing]);
  const cooperative = view.kind === 'day';
  // Today's view with a flight or a boat reaches to its far end.
  const travels = view.kind === 'today' && [...drawing.flights, ...tripBoats(trip)].some((leg) => leg.date === today);
  // A day that flies between its ports is framed as wide as the whole way.
  const ported = view.kind === 'day' && Boolean(trip.itinerary?.find((day) => day.date === view.date)?.transport?.ports?.length);
  const todayStop = trip.itinerary?.find((day) => day.date === today)?.stopId;
  const opener = useRef(onOpenStep);
  const openStay = useContext(OpenStay);
  const canOpenStay = openStay !== undefined;
  const stayOpener = useRef(openStay);
  useEffect(() => {
    opener.current = onOpenStep;
    stayOpener.current = openStay;
  });
  // Live values for `style.load`, which fires again after each theme swap.
  const live = useRef({ locale, isDark, lines, marks, bases, sides });
  useEffect(() => { live.current = { locale, isDark, lines, marks, bases, sides }; });

  useEffect(() => {
    const container = node.current;
    const start = drawing.pieces[0]?.[0] ?? live.current.marks[0]?.coords;
    if (!container || !start) return undefined;
    const instance = new maplibregl.Map({
      container,
      style: basemapStyle(live.current.isDark),
      attributionControl: { compact: true },
      locale: basemapLocale(live.current.locale),
      center: toLngLat(start),
      zoom: 5,
      cooperativeGestures: cooperative,
    });
    map.current = instance;
    guardBasemap(instance, live.current.isDark);
    // The colours are the page's tokens, read where MapLibre cannot reach CSS.
    const token = (name: string) => getComputedStyle(container).getPropertyValue(name).trim();
    // A style load starts from an empty layer list, a theme swap included.
    instance.on('style.load', () => {
      const now = live.current;
      applyBasemapTheme(instance, now.locale, now.isDark);
      const paint = linePaint(token);
      for (const line of LINES) {
        const id = `retk-${line}`;
        instance.addSource(id, { type: 'geojson', data: linesFeature(now.lines[line]) });
        const solid = line !== 'flights' && line !== 'boats';
        instance.addLayer({
          id,
          type: 'line',
          source: id,
          layout: solid ? { 'line-join': 'round', 'line-cap': 'round' } : {},
          paint: paint[line],
        });
      }
      addNames(instance, token, nameFeatures(now.marks, now.locale), takenFeatures(now.marks, now.bases, now.sides));
    });
    for (const stop of routeStops(trip)) {
      const stay = baseStays(trip, stop.id)[0];
      const element = pinElement(stop.photo, stay && canOpenStay ? () => { stayOpener.current?.(stay); } : undefined);
      if (stay && canOpenStay) element.dataset.stay = stay.id;
      element.dataset.stop = stop.id;
      const side = live.current.sides.get(stop.id);
      if (side) {
        const name = document.createElement('span');
        name.className = `retk-pin__name is-${side}`;
        element.append(name);
      }
      new maplibregl.Marker({ element }).setLngLat(toLngLat(stop.coords)).addTo(instance);
    }
    return () => {
      instance.remove();
      map.current = null;
    };
  }, [trip, drawing, cooperative, canOpenStay]);

  // The pins' names follow the page's language, and today's base stands out.
  useEffect(() => {
    for (const stop of routeStops(trip)) {
      const pin = node.current?.querySelector<HTMLElement>(`.retk-pin[data-stop="${CSS.escape(stop.id)}"]`);
      if (!pin) continue;
      pin.classList.toggle('is-today', stop.id === todayStop);
      pin.title = t(stop.shortName, locale);
      const name = pin.querySelector('.retk-pin__name');
      if (name) name.textContent = pin.title;
    }
  }, [locale, trip, todayStop, drawing, cooperative]);

  // The marks and lines of the view, moved without rebuilding the map.
  useEffect(() => {
    const instance = map.current;
    if (!instance) return undefined;
    for (const line of LINES) void instance.getSource<maplibregl.GeoJSONSource>(`retk-${line}`)?.setData(linesFeature(lines[line]));
    void instance.getSource<maplibregl.GeoJSONSource>(NAMES)?.setData(nameFeatures(marks, locale));
    void instance.getSource<maplibregl.GeoJSONSource>(TAKEN)?.setData(takenFeatures(marks, bases, sides));
    const shown = new Set(bases.map((base) => base.id));
    for (const pin of node.current?.querySelectorAll<HTMLElement>('.retk-pin') ?? []) {
      pin.hidden = !shown.has(pin.dataset.stop ?? '');
    }
    const reach = view.kind === 'journey' || ported ? CROWDED_KM_FAR : CROWDED_KM;
    const around = [...marks.filter((mark) => mark.kind === 'plane').map((mark) => mark.coords), ...bases.map((base) => base.coords)];
    const open = opener.current ? (event: DayEvent) => { opener.current?.(event); } : undefined;
    const markers = marks.map((mark) =>
      new maplibregl.Marker({
        element: spotElement(mark, locale, today, open),
        anchor: mark.kind === 'plane' ? planeAnchor(mark, around, reach) : 'center',
      })
        .setLngLat(toLngLat(mark.coords))
        .addTo(instance));
    return () => { for (const marker of markers) marker.remove(); };
  }, [lines, marks, bases, sides, view, ported, locale, today, drawing, cooperative]);

  // A theme swap rebuilds the style; `style.load` draws everything again.
  useEffect(() => {
    if (map.current) swapBasemap(map.current, isDark);
  }, [isDark]);

  useEffect(() => {
    const bounds = boundsOf(scopeFrame(trip, today, view).map(toLngLat));
    if (map.current && bounds) {
      map.current.fitBounds(bounds, { ...fitOptions(view, drawing.road, travels, covered, ported), duration: 0 });
    }
  }, [trip, today, view, drawing, travels, covered, ported, cooperative]);

  return <div ref={node} className={`retk-tripmap ${className}`} data-scope={view.kind} role="region" aria-label={label} />;
}
