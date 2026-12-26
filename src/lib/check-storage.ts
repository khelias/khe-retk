import type { CheckItem } from '@/data/types';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Ticks are stored by id, since an index moves with an edit or a sync
 *  operation. The index-keyed v1 entry is left alone, so a revert still finds
 *  its ticks. */
const v1Key = (tripId: string) => `khe-trips-check:${tripId}`;
export const checkKey = (tripId: string) => `khe-trips-check-v2:${tripId}`;

/** The page's localStorage, or nothing where reading it throws. */
export function pageStore(): Store | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function readArray(store: Store | undefined, key: string): unknown[] | undefined {
  try {
    const raw = store?.getItem(key) ?? null;
    if (raw === null) return undefined;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** The ids ticked for a trip. Without a v2 entry, the v1 indexes are read
 *  through the current list (an index past its end is dropped) and written to
 *  v2 once; an existing v2 entry wins. */
export function loadChecked(store: Store | undefined, tripId: string, items: readonly CheckItem[]): Set<string> {
  const stored = readArray(store, checkKey(tripId));
  if (stored) return new Set(stored.filter((value): value is string => typeof value === 'string'));
  const legacy = readArray(store, v1Key(tripId));
  if (!legacy) return new Set();
  const ids = new Set(
    legacy.flatMap((value) => {
      const item = typeof value === 'number' ? items[value] : undefined;
      return item ? [item.id] : [];
    }),
  );
  saveChecked(store, tripId, ids);
  return ids;
}

export function saveChecked(store: Store | undefined, tripId: string, ids: ReadonlySet<string>): void {
  try {
    store?.setItem(checkKey(tripId), JSON.stringify([...ids]));
  } catch {
    // ignore storage failures (private mode, quota)
  }
}
