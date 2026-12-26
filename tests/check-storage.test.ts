import { beforeEach, describe, expect, it } from 'vitest';
import type { CheckItem } from '../src/data/types';
import { checkKey, loadChecked, saveChecked } from '../src/lib/check-storage';

const items: CheckItem[] = ['passport', 'charger', 'sunscreen', 'adapter'].map((id) => ({ id, text: id }));
const OLD = 'khe-trips-check:trip';

beforeEach(() => { localStorage.clear(); });

describe('checklist ticks', () => {
  it('moves the v1 indexes onto the ids of the items they pointed at, and leaves the old key', () => {
    localStorage.setItem(OLD, JSON.stringify([0, 2]));
    expect([...loadChecked(localStorage, 'trip', items)]).toEqual(['passport', 'sunscreen']);
    expect(localStorage.getItem(OLD)).toBe('[0,2]');
    expect(JSON.parse(localStorage.getItem(checkKey('trip')) ?? 'null')).toEqual(['passport', 'sunscreen']);
  });

  it('drops an index past the list, and anything that is not an index', () => {
    localStorage.setItem(OLD, JSON.stringify([1, 9, 'x', -1, 1.5]));
    expect([...loadChecked(localStorage, 'trip', items)]).toEqual(['charger']);
  });

  it('lets an existing v2 entry win over the old key', () => {
    localStorage.setItem(OLD, JSON.stringify([0, 1]));
    localStorage.setItem(checkKey('trip'), JSON.stringify(['adapter']));
    expect([...loadChecked(localStorage, 'trip', items)]).toEqual(['adapter']);
  });

  it('keeps a tick on its item when the list is reordered', () => {
    saveChecked(localStorage, 'trip', new Set(['sunscreen']));
    const reordered = [...items].reverse();
    expect([...loadChecked(localStorage, 'trip', reordered)]).toEqual(['sunscreen']);
  });

  it('reads nothing from a trip with no entry, and survives a missing or broken store', () => {
    expect(loadChecked(localStorage, 'trip', items).size).toBe(0);
    localStorage.setItem(checkKey('trip'), 'not json');
    expect(loadChecked(localStorage, 'trip', items).size).toBe(0);
    expect(loadChecked(undefined, 'trip', items).size).toBe(0);
    expect(() => { saveChecked(undefined, 'trip', new Set(['a'])); }).not.toThrow();
  });
});
