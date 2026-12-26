import type { TrekRead } from './read';

/** Whether a point must not be shown: home, for the reader (ADR-019). */
export type Hidden = (lat: number, lng: number) => boolean;

/** The read without the places, stays, endpoints and journal entries at a hidden point,
 *  their names, addresses and photos with them. Nobody looks at a report here, unlike `npm run trim:home`. */
export function withoutHidden(read: TrekRead, hidden: Hidden): TrekRead {
  const shown = (lat: number | null | undefined, lng: number | null | undefined): boolean =>
    typeof lat !== 'number' || typeof lng !== 'number' || !hidden(lat, lng);
  return {
    ...read,
    days: read.days.map((day) => ({
      ...day,
      assignments: day.assignments.filter(({ place }) => shown(place.lat, place.lng)),
    })),
    accommodations: read.accommodations.filter((stay) => shown(stay.place_lat, stay.place_lng)),
    reservations: read.reservations.map((reservation) => ({
      ...reservation,
      endpoints: reservation.endpoints.filter((end) => shown(end.lat, end.lng)),
    })),
    journal: read.journal.filter((entry) => shown(entry.location_lat, entry.location_lng)),
  };
}
