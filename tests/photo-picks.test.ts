import { describe, expect, it } from 'vitest';
import { photoPicksSchema, pickIds } from '../src/data/photo-picks';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const D = '44444444-4444-4444-8444-444444444444';

const parse = (day: unknown) => photoPicksSchema.safeParse({ days: { '2026-05-15': day } });

describe('photoPicksSchema', () => {
  it.each([[[A]], [[A, B]], [[A, B, C]]])('takes one to three photos a day', (day) => {
    expect(parse(day).success).toBe(true);
  });

  it.each([
    ['no photo', []],
    ['four photos', [A, B, C, D]],
    ['a photo twice in a day', [A, A]],
    ['a bare string', A],
  ])('refuses %s', (_, day) => {
    expect(parse(day).success).toBe(false);
  });
});

describe('pickIds', () => {
  it('returns every id once', () => {
    const one = photoPicksSchema.parse({ hero: A, days: { '2026-05-15': [A, B], '2026-05-16': [B, C] } });
    const two = photoPicksSchema.parse({ days: { '2031-08-01': [C] } });
    expect(pickIds([one, two]).sort()).toEqual([A, B, C]);
  });
});
