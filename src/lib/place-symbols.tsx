import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CircleDashed, Eye, Footprints, Home, Plane, Ship, Star, Trees } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { PlaceType } from '@/data/types';
import type { Text } from '@/lib/locale';

/**
 * Map-key symbol system: each route `PlaceType` gets a distinct Lucide glyph and
 * a localized label so the route map reads as a legend instead of anonymous
 * coloured dots. Colours live in `placeTypeColor` (trip-helpers).
 */
export const placeTypeIcon: Record<PlaceType, LucideIcon> = {
  base: Home,
  view: Eye,
  nature: Trees,
  walk: Footprints,
  kids: Star,
  logistics: Plane,
  optional: CircleDashed,
};

export const placeTypeLabel: Record<PlaceType, Text> = {
  base: { et: 'Ööbimispaik', en: 'Base' },
  view: { et: 'Vaade', en: 'View' },
  nature: { et: 'Loodus', en: 'Nature' },
  walk: { et: 'Matk', en: 'Hike' },
  kids: { et: 'Lastele', en: 'For the kids' },
  logistics: { et: 'Logistika', en: 'Logistics' },
  optional: { et: 'Valikuline', en: 'Optional' },
};

/** Order the legend and marker rendering follow (base handled as numbered stops). */
export const placeTypeOrder: readonly PlaceType[] = [
  'base',
  'view',
  'nature',
  'walk',
  'kids',
  'logistics',
  'optional',
];

/** Pre-rendered white glyph markup for map-marker HTML (strings, not React
 *  nodes). Rendered once at module load. */
export const placeTypeSvg: Record<PlaceType, string> = Object.fromEntries(
  placeTypeOrder.map((type) => [
    type,
    renderToStaticMarkup(
      createElement(placeTypeIcon[type], { size: 13, color: '#ffffff', strokeWidth: 2.5 }),
    ),
  ]),
) as Record<PlaceType, string>;

const glyph = (icon: LucideIcon) => renderToStaticMarkup(createElement(icon, { size: 14, strokeWidth: 2.5, 'aria-hidden': true }));

/** The glyph on a trip map's mark that says how a place is reached, in the
 *  mark's own colour; a place reached by car or transit is a plain dot. */
export const markGlyph: Record<'plane' | 'boat' | 'walk', string> = {
  plane: glyph(Plane),
  boat: glyph(Ship),
  walk: glyph(Footprints),
};
