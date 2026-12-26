import { describe, expect, it } from 'vitest';
import { forecastRequest, parseForecast } from '@/lib/forecast';

describe('the live forecast', () => {
  it('asks for a point rounded to about a kilometre, at the base’s altitude when it has one', () => {
    const url = new URL(forecastRequest({ coords: [35.123456, 25.654321], weather: { high: 21, low: 14, wet: 0.1, basis: 'normal', elevation: 12 } }));
    expect(url.searchParams.get('latitude')).toBe('35.12');
    expect(url.searchParams.get('longitude')).toBe('25.65');
    expect(url.searchParams.get('elevation')).toBe('12');
    expect(new URL(forecastRequest({ coords: [1, 2] })).searchParams.has('elevation')).toBe(false);
  });

  it('reads the days in whole numbers and leaves out one without both temperatures', () => {
    const days = parseForecast({
      daily: {
        time: ['2027-04-10', '2027-04-11', '2027-04-12'],
        temperature_2m_max: [21.6, 20.1, 19],
        temperature_2m_min: [14.4, null, 13],
        precipitation_probability_max: [20, 10, null],
      },
    });
    expect(days).toEqual([
      { date: '2027-04-10', high: 22, low: 14, rain: 20 },
      { date: '2027-04-12', high: 19, low: 13 },
    ]);
  });

  it('gives no days for an answer of another shape', () => {
    expect(parseForecast({ error: true, reason: 'too many requests' })).toEqual([]);
  });
});
