import { afterEach, describe, expect, it } from 'vitest';
import { Info } from '../src/retk/Info';
import { demoTrip } from './fixtures/demo-trip';
import { render } from './render';

// Lapland sleeps two of its seven nights on the night train (5 and 12 December).
const lapland = demoTrip('lapland-2026');

describe('Info counts nights as the shelf does', () => {
  afterEach(() => { document.body.replaceChildren(); });

  it('counts a night aboard beside the stays, in the total and the bar', async () => {
    const stayNights = (lapland.stays ?? []).reduce((sum, stay) => sum + (stay.days?.length ?? 0), 0);
    expect(stayNights).toBe(lapland.nights - 2);
    const page = await render(<Info trip={lapland} locale="et" today="2026-12-09" heading />);
    expect(page.querySelector('.retk-panel__note')?.textContent).toBe(`${String(lapland.nights)} ööd`);
    const bar = [...page.querySelectorAll<HTMLElement>('.retk-bar-chart:not(.retk-bar-chart--money) > span')];
    expect(bar.reduce((sum, span) => sum + Number(span.style.flexGrow), 0)).toBe(lapland.nights);
    // The first night, on the train north, is the bar's first span, and over.
    expect(bar[0]?.className).toBe('is-past');
    expect(bar[0]?.style.flexGrow).toBe('1');
  });
});
