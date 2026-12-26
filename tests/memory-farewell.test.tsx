import { afterEach, describe, expect, it } from 'vitest';
import { Memory } from '../src/retk/MemoryPage';
import { demoTrip } from './fixtures/demo-trip';
import { render } from './render';

const lapland = demoTrip('lapland-2026');

describe('the look-back ends with the page’s own farewell', () => {
  afterEach(() => { document.body.replaceChildren(); });

  it('says it last, in the language of the page', async () => {
    for (const [locale, words] of [['et', 'Head reisi!'], ['en', 'Safe travels!']] as const) {
      const page = await render(<Memory trip={lapland} locale={locale} />);
      const body = page.querySelector('.retk-memory__body');
      expect(body?.lastElementChild?.textContent).toBe(words);
      expect(body?.lastElementChild?.className).toBe('retk-memory__bye');
    }
  });
});
