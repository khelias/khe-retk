import { setWorkerUrl } from 'maplibre-gl';
import type * as GeoJSON from 'geojson';
import type {
  DataDrivenPropertyValueSpecification,
  LngLatLike,
  Map as MapLibreMap,
  StyleSpecification,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { Coords } from '@/data/types';
import { t } from './i18n';
import type { Locale, Localized } from './locale';
import { TILE_ORIGIN } from './offline';

/**
 * Shared basemap setup for both maps (the printed plan's route map, the trip page's map).
 *
 * Tiles come from OpenFreeMap: keyless, account-free, planet-wide OpenMapTiles
 * vector tiles. The previous CARTO raster basemap started stamping "API KEY
 * REQUIRED" across unauthenticated tiles, which is the failure mode this setup
 * is built to avoid — a vector style means the tile source is one URL, so
 * swapping OpenFreeMap for a self-hosted PMTiles file later is a config change
 * rather than a rewrite.
 *
 * Attribution is mandatory (OSM ODbL) and the old raster setup suppressed it
 * entirely, which is part of why CARTO started stamping its tiles. The
 * OpenFreeMap TileJSON carries its own attribution string, so every map just
 * needs to leave MapLibre's attribution control switched on.
 */

/**
 * MapLibre spawns its tile worker from a URL it resolves itself, and neither
 * Vite nor Rolldown picks that construction up: the worker chunk is never
 * emitted, the SPA fallback answers the request with index.html, and the worker
 * dies on parse. The map then renders its background and markers but requests
 * no tiles and reports no error. Handing MapLibre a URL the bundler did emit is
 * the fix; `?worker&url` bundles the worker with its shared chunk.
 */
setWorkerUrl(maplibreWorkerUrl);

const STYLE_URL: Record<'light' | 'dark', string> = {
  light: `${TILE_ORIGIN}/styles/positron`,
  dark: `${TILE_ORIGIN}/styles/dark`,
};

export function basemapStyle(isDark: boolean): string {
  return STYLE_URL[isDark ? 'dark' : 'light'];
}

/** MapLibre's own strings, keyed as in its `defaultLocale`: the gesture hint,
 *  control titles and the canvas and popup labels a screen reader reads. */
const MAP_STRINGS: Record<string, Localized> = {
  'Map.Title': { et: 'Kaart', en: 'Map' },
  'Popup.Close': { et: 'Sulge', en: 'Close' },
  'CooperativeGesturesHandler.WindowsHelpText': {
    et: 'Kaardi suumimiseks hoia all Ctrl ja keri',
    en: 'Use Ctrl + scroll to zoom the map',
  },
  'CooperativeGesturesHandler.MacHelpText': {
    et: 'Kaardi suumimiseks hoia all ⌘ ja keri',
    en: 'Use ⌘ + scroll to zoom the map',
  },
  'CooperativeGesturesHandler.MobileHelpText': {
    et: 'Kaardi liigutamiseks kasuta kahte sõrme',
    en: 'Use two fingers to move the map',
  },
  'NavigationControl.ZoomIn': { et: 'Suurenda', en: 'Zoom in' },
  'NavigationControl.ZoomOut': { et: 'Vähenda', en: 'Zoom out' },
  'AttributionControl.ToggleAttribution': { et: 'Kaardi allikad', en: 'Map sources' },
};

export function basemapLocale(locale: Locale): Record<string, string> {
  return Object.fromEntries(Object.entries(MAP_STRINGS).map(([key, text]) => [key, t(text, locale)]));
}

/** Ground and water tints, so the basemap sits in the KHE palette instead of
 *  the upstream neutral grey. Kept in step with the tokens in `styles.css`. */
const TINT: Record<'light' | 'dark', { ground: string; water: string }> = {
  light: { ground: '#EFEAE0', water: '#D7DED8' },
  dark: { ground: '#141817', water: '#222825' },
};

/** How long a map waits for its style on a poor connection before drawing without it. */
const STYLE_WAIT_MS = 8000;

/** The plain ground a map draws on when the basemap cannot be reached: the route line and
 *  the markers are the app's own and need nothing from the network. */
function fallbackStyle(isDark: boolean): StyleSpecification {
  return {
    version: 8,
    sources: {},
    layers: [{ id: 'background', type: 'background', paint: { 'background-color': TINT[isDark ? 'dark' : 'light'].ground } }],
  };
}

const styleWaits = new WeakMap<MapLibreMap, ReturnType<typeof setTimeout>>();
const shownTheme = new WeakMap<MapLibreMap, boolean>();
const onFallback = new WeakSet<MapLibreMap>();

function stopWaiting(map: MapLibreMap): void {
  clearTimeout(styleWaits.get(map));
  styleWaits.delete(map);
}

function waitForStyle(map: MapLibreMap): void {
  stopWaiting(map);
  styleWaits.set(map, setTimeout(() => { drawWithoutBasemap(map); }, STYLE_WAIT_MS));
}

function drawWithoutBasemap(map: MapLibreMap): void {
  stopWaiting(map);
  onFallback.add(map);
  map.setStyle(fallbackStyle(shownTheme.get(map) ?? false), { diff: false });
}

function showBasemap(map: MapLibreMap, isDark: boolean): void {
  onFallback.delete(map);
  shownTheme.set(map, isDark);
  waitForStyle(map);
  map.setStyle(basemapStyle(isDark), { diff: false });
}

/**
 * Call right after creating a map. Until a style has loaded, any error means the style itself
 * did not arrive; `style.load` then never fires, and the route line, drawn from that event,
 * would be missing too. A map drawn without its basemap asks for it again when the network returns.
 */
export function guardBasemap(map: MapLibreMap, isDark: boolean): void {
  shownTheme.set(map, isDark);
  waitForStyle(map);
  map.on('style.load', () => { stopWaiting(map); });
  // A listener here silences MapLibre's own logging, so the errors it does not act on are logged.
  map.on('error', (event) => {
    if (styleWaits.has(map)) drawWithoutBasemap(map);
    else console.error(event.error);
  });
  const retry = () => { if (onFallback.has(map)) showBasemap(map, shownTheme.get(map) ?? false); };
  window.addEventListener('online', retry);
  map.on('remove', () => {
    stopWaiting(map);
    window.removeEventListener('online', retry);
  });
}

/** The theme's basemap on a map set up with `guardBasemap`. Rebuilt rather than diffed, so
 *  `style.load` always fires and the tint and the route line come back. */
export function swapBasemap(map: MapLibreMap, isDark: boolean): void {
  if (shownTheme.get(map) !== isDark) showBasemap(map, isDark);
}

/** Data coordinates are authored `[lat, lng]` (the Leaflet order the atlas was
 *  built with). MapLibre wants `[lng, lat]`. */
export function toLngLat(coords: Coords): [number, number] {
  return [coords[1], coords[0]];
}

/** A run of `[lat, lng]` points as a GeoJSON line for a map source. */
export function lineFeature(coords: readonly Coords[]): GeoJSON.Feature<GeoJSON.LineString> {
  return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords.map(toLngLat) } };
}

/** Several runs of points as one source, with a gap between them; a run of
 *  one point is no line. */
export function linesFeature(pieces: readonly (readonly Coords[])[]): GeoJSON.Feature<GeoJSON.MultiLineString> {
  const coordinates = pieces.filter((piece) => piece.length > 1).map((piece) => piece.map(toLngLat));
  return { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates } };
}

/**
 * Re-tint and relabel the basemap. Must run after every style load, including
 * a theme swap, because `setStyle` replaces the whole layer list.
 *
 * Labels prefer the viewing language and fall back through the Latin
 * transliteration to the local name, so an Estonian reader gets "Kopenhaagen"
 * where OSM has it and never an empty label where it does not.
 */
export function applyBasemapTheme(map: MapLibreMap, locale: Locale, isDark: boolean): void {
  const style = map.getStyle() as StyleSpecification | undefined;
  if (!style?.layers) return;

  const tint = TINT[isDark ? 'dark' : 'light'];
  const nameField: DataDrivenPropertyValueSpecification<string> = [
    'coalesce',
    ['get', `name:${locale}`],
    ['get', 'name:latin'],
    ['get', 'name'],
  ];

  for (const layer of style.layers) {
    if (layer.id === 'background') {
      map.setPaintProperty(layer.id, 'background-color', tint.ground);
      continue;
    }
    if (layer.id === 'water' && layer.type === 'fill') {
      map.setPaintProperty(layer.id, 'fill-color', tint.water);
      continue;
    }
    if (layer.type === 'symbol' && layer.layout && 'text-field' in layer.layout) {
      map.setLayoutProperty(layer.id, 'text-field', nameField);
    }
  }
}

/** Bounds helper: MapLibre has no `latLngBounds(points)` constructor. */
export function boundsOf(points: readonly LngLatLike[]): [[number, number], [number, number]] | null {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const point of points) {
    const [lng, lat] = point as [number, number];
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  if (!Number.isFinite(west)) return null;
  return [
    [west, south],
    [east, north],
  ];
}
