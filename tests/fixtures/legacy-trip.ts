import type { Trip } from '../../src/data/types';

/**
 * A trip in the dateless shape the schema still reads (a day with `dnum`,
 * `dow` and `mon` and no `date`, steps whose times are words, no event
 * roles). Every day has a date since schema v23, so what
 * only holds for a dateless trip is tested on this one.
 */
export const legacyTrip: Trip = {
  id: 'legacy-fixture',
  status: 'archived',
  coords: [50.1, 14.4],
  title: 'Legacy fixture',
  shortTitle: 'Legacy',
  season: 'Winter',
  startDate: '2026-02-12',
  nights: 2,
  summary: 'A trip whose days carry only display labels.',
  itinerary: [
    {
      id: 'legacy-day-1',
      dnum: '12',
      dow: { et: 'N', en: 'Thu' },
      mon: { et: 'veebr', en: 'Feb' },
      title: 'Arrival',
      events: [
        { id: 'legacy-arrive', time: 'hommik', label: 'Arrive', resourceIds: ['legacy-park'] },
        { id: 'legacy-dinner', time: 'õhtu', label: 'Dinner' },
      ],
    },
    {
      id: 'legacy-day-2',
      dnum: '13',
      dow: { et: 'R', en: 'Fri' },
      mon: { et: 'veebr', en: 'Feb' },
      title: 'Museums',
      events: [
        { id: 'legacy-museum', time: 'päev', label: 'Museum' },
        { id: 'legacy-boat', time: 'õhtu', label: 'Boat' },
      ],
    },
    {
      id: 'legacy-day-3',
      dnum: '14',
      dow: { et: 'L', en: 'Sat' },
      mon: { et: 'veebr', en: 'Feb' },
      title: 'Free day',
      events: [{ id: 'legacy-free', time: 'päev', label: 'Free' }],
    },
  ],
  resources: [{ id: 'legacy-park', kind: 'official', label: 'Park', url: 'https://example.com' }],
};
