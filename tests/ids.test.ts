import { describe, expect, it } from 'vitest';
import { ID_MAX, ID_PATTERN } from '../src/lib/ids';

describe('ID_PATTERN', () => {
  it('takes kebab-case names and refuses the rest', () => {
    for (const ok of ['fell-hike', 'rantatie', 'k3x9a0qz', 'a', '2026-05-16']) expect(ok).toMatch(ID_PATTERN);
    for (const bad of ['', 'Fell', 'fell_hike', '-fell', 'fell-', 'fell--hike', 'fell hike']) expect(bad).not.toMatch(ID_PATTERN);
    expect(ID_MAX).toBe(64);
  });
});
