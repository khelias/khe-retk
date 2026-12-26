import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoTrip } from './fixtures/demo-trip';
import { render } from './render';

const lapland = demoTrip('lapland-2026');

const nav = { href: (slug: string) => `/${slug}`, go: () => undefined };

async function renderDemo(): Promise<HTMLElement> {
  vi.stubEnv('VITE_DEMO_BUILD', '1');
  vi.resetModules();
  const [{ Shelf }, { RetkTrip }, { useMinutes }] = await Promise.all([
    import('../src/retk/Shelf'),
    import('../src/retk/RetkTrip'),
    import('../src/lib/use-now'),
  ]);
  function Minute() {
    return <output>{useMinutes()}</output>;
  }
  return render(
    <>
      <Shelf trips={[lapland]} locale="en" nav={nav} />
      <RetkTrip trip={lapland} view="start" locale="en" isDark={false} nav={nav} onLocaleChange={() => undefined} onToggleTheme={() => undefined} />
      <Minute />
    </>,
  );
}

describe('the demo clock (ADR-018)', () => {
  const zone = process.env.TZ;
  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  // The device in another month, and on either side of the date line.
  for (const tz of ['Pacific/Pago_Pago', 'Asia/Tokyo']) {
    it(`stands at 9 December 2026, 11:40, in ${tz}`, async () => {
      process.env.TZ = tz;
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2027-07-20T22:30:00Z'));
      const page = await renderDemo();
      const text = page.textContent;
      // The shelf: Lapland is under way, on its fifth day (5 to 12 December).
      expect(text).toContain('On the road · day 5 of 8');
      // Täna: the day of 9 December, a Wednesday.
      expect(text).toContain('Wednesday 9 December');
      expect(page.querySelector('output')?.textContent).toBe('700');
      // A live forecast would be today's real one, not 9 December's: the averages stand.
      expect(page.querySelector('.retk-weather')?.getAttribute('aria-label')).toMatch(/average for these dates$/);
    });
  }
});
