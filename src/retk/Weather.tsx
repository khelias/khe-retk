import { useContext } from 'react';
import { ChevronRight, ExternalLink } from 'lucide-react';
import type { DayCard, StopWeather, Trip } from '@/data/types';
import type { Locale, Text } from '@/lib/locale';
import { capitalize, SUNNY_SHARE, t, weatherBasisLabel, weatherExtra, weekdayDate, WET_SHARE } from '@/lib/i18n';
import { forecastRequest, useForecast, type ForecastDay } from '@/lib/forecast';
import { forecastForDay, weatherStopForDay } from '@/lib/trip-resources';
import { WeatherArt, type Sky } from './Cover';
import { OpenWeather } from './open-weather';
import { Sheet } from './Sheet';

const copy = {
  weather: { et: 'Ilm', en: 'Weather' },
  usually: { et: 'tavaliselt sel ajal', en: 'average for these dates' },
  forecast: { et: 'prognoos', en: 'forecast' },
  byDay: { et: 'päeval', en: 'by day' },
  byNight: { et: 'öösel', en: 'by night' },
  measured: { et: 'Mõõdetud nendel päevadel.', en: 'Measured on these days.' },
  soon: { et: 'Üheksa päeva enne näed siin prognoosi.', en: 'Nine days before, the forecast shows here.' },
  notYet: { et: 'Prognoosi pole veel saadud.', en: 'No forecast has arrived yet.' },
  average: { et: 'Nende päevade keskmine.', en: 'The average for these days.' },
  updates: { et: 'Prognoos uueneb ise.', en: 'The forecast updates itself.' },
  source: { et: 'Allikas', en: 'Source' },
  detailed: { et: 'Täpsem prognoos', en: 'Detailed forecast' },
  dry: { et: 'Vihmapäevi peaaegu pole', en: 'Hardly any rainy days' },
  stayedDry: { et: 'Vihma ei sadanud', en: 'No rain' },
  rainedMostly: { et: 'Enamikul päevadel sadas', en: 'It rained on most days' },
  rainedSome: { et: 'Mõnel päeval sadas', en: 'It rained on some days' },
} satisfies Record<string, Text>;

/** How many days after its own a forecast lists. */
const AHEAD = 4;

/** A forecast's sky, from its chance of rain; a cloud when it gives none. */
const skyOfForecast = ({ rain }: ForecastDay): Sky => (rain === undefined ? 'cloud' : rain >= 60 ? 'rain' : rain >= 30 ? 'cloud' : 'sun');
const skyOfShare = (wet: number): Sky => (wet >= WET_SHARE ? 'rain' : wet <= SUNNY_SHARE ? 'sun' : 'cloud');

/** A day's weather as the page shows it: the forecast for the day once it has
 *  arrived, else its base's averages, or its measurements once travelled. */
function useDayWeather(trip: Trip, day: DayCard, today: string) {
  const stop = weatherStopForDay(trip, day);
  // Set from today to nine days ahead, and never in the demo, whose stops have
  // no forecast page and whose clock stands still (ADR-018).
  const page = forecastForDay(trip, day, today);
  const days = useForecast(stop && page ? forecastRequest(stop) : undefined);
  const weather = stop?.weather;
  if (!stop || !weather) return undefined;
  const forecast = days?.find((entry) => entry.date === day.date);
  const ahead = forecast ? (days ?? []).filter((entry) => entry.date > forecast.date).slice(0, AHEAD) : [];
  // Say whose weather this is when the day is spent away from its own bed.
  const away = stop.id === day.stopId ? undefined : stop;
  const { high, low } = forecast ?? weather;
  const sky = forecast ? skyOfForecast(forecast) : skyOfShare(weather.wet);
  return { stop, weather, page, forecast, ahead, away, high, low, sky };
}

interface WeatherProps {
  trip: Trip;
  day: DayCard;
  locale: Locale;
  today: string;
}

/** A day's weather in one row: a drawn sky, the day's and the night's degrees
 *  and where they come from. It opens the rest. */
export function WeatherRow({ trip, day, locale, today }: WeatherProps) {
  const open = useContext(OpenWeather);
  const shown = useDayWeather(trip, day, today);
  if (!shown) return null;
  const { weather, forecast, away, high, low, sky } = shown;
  const basis = forecast ? copy.forecast : weather.basis === 'observed' ? weatherBasisLabel.observed : copy.usually;
  const label = [away ? t(away.shortName, locale) : '', t(basis, locale)].filter(Boolean).join(' · ');
  const spoken = `${t(copy.weather, locale)}: ${t(copy.byDay, locale)} ${String(high)}°, ${t(copy.byNight, locale)} ${String(low)}°, ${label}`;
  return (
    <button type="button" className="retk-weather" data-weather={day.id} aria-label={spoken} onClick={() => { open?.(day); }}>
      <WeatherArt color={trip.color} sky={sky} size={48} />
      <span className="retk-weather__text">
        <span className="retk-weather__high">{high}°</span>
        <span className="retk-weather__low">{low}°</span>
        <span className="retk-weather__label">{label}</span>
      </span>
      <ChevronRight className="retk-icon" aria-hidden="true" />
    </button>
  );
}

/** The rain in words: how often to expect it, or, once travelled, how it was.
 *  A stay of a few nights says nothing in tenths. */
function rainText({ basis, wet }: StopWeather): Text {
  const tenths = Math.round(wet * 10);
  if (basis === 'observed') return wet === 0 ? copy.stayedDry : wet >= WET_SHARE ? copy.rainedMostly : copy.rainedSome;
  return tenths === 0 ? copy.dry : { et: `Vihma ${String(tenths)} päeval 10-st`, en: `Rain on ${String(tenths)} days in 10` };
}

/** The rain in a line, with ten drops when it is a chance or a share of days
 *  to expect: as many filled as in ten. */
function Rain({ drops, text }: { drops?: number; text: string }) {
  return (
    <p className="retk-drops">
      {drops === undefined ? null : (
        <span aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <svg key={i} className={i < drops ? 'is-wet' : undefined} viewBox="0 0 12 16" width="13" height="17">
              <path d="M6 1C6 1 1 7.2 1 10.5a5 5 0 0 0 10 0C11 7.2 6 1 6 1Z" />
            </svg>
          ))}
        </span>
      )}
      {text}
    </p>
  );
}

/** What a day's weather row opens: the two numbers, the rain, the days ahead
 *  once there is a forecast, and where it all comes from. */
export function WeatherSheet({ trip, day, locale, today, onClose }: WeatherProps & { onClose: () => void }) {
  const shown = useDayWeather(trip, day, today);
  if (!shown) return null;
  const { stop, weather, page, forecast, ahead, high, low, sky } = shown;
  const extra = forecast ? undefined : weatherExtra(weather);
  const note = forecast
    ? copy.updates
    : weather.basis === 'observed'
      ? copy.measured
      : weather.years
        ? { et: `Nende päevade keskmine aastatest ${weather.years}.`, en: `The average for these days, ${weather.years}.` }
        : copy.average;
  const pending = forecast ? undefined : page ? copy.notYet : day.date && day.date > today && weather.forecastUrl ? copy.soon : undefined;
  const chance = forecast?.rain;
  return (
    <Sheet
      locale={locale}
      modal
      onClose={onClose}
      opener={`[data-weather="${CSS.escape(day.id)}"]`}
      when={day.date ? weekdayDate(day.date, locale) : undefined}
      title={`${t(copy.weather, locale)} · ${t(stop.shortName, locale)}`}
    >
      <div className="retk-sky">
        <WeatherArt color={trip.color} sky={sky} size={88} />
        <p><strong>{high}°</strong>{t(copy.byDay, locale)}</p>
        <p><strong>{low}°</strong>{t(copy.byNight, locale)}</p>
      </div>
      {chance !== undefined ? (
        <Rain drops={Math.round(chance / 10)} text={t({ et: `Vihma tõenäosus ${String(chance)}%`, en: `${String(chance)}% chance of rain` }, locale)} />
      ) : forecast ? null : (
        <Rain drops={weather.basis === 'observed' ? undefined : Math.round(weather.wet * 10)} text={t(rainText(weather), locale)} />
      )}
      {extra ? <p className="retk-sheet__detail">{capitalize(t(extra, locale))}</p> : null}
      {ahead.length > 0 ? (
        <ul className="retk-ahead">
          {ahead.map((entry) => (
            <li key={entry.date}>
              <strong>{weekdayDate(entry.date, locale)}</strong>
              <WeatherArt color={trip.color} sky={skyOfForecast(entry)} size={32} />
              <span>{entry.rain === undefined ? '' : t({ et: `vihm ${String(entry.rain)}%`, en: `rain ${String(entry.rain)}%` }, locale)}</span>
              <span><strong>{entry.high}°</strong> {entry.low}°</span>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="retk-sheet__source">
        {t(note, locale)} {pending ? `${t(pending, locale)} ` : ''}
        {t(copy.source, locale)}: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>
      </p>
      {page ? (
        <div className="retk-sheet__actions">
          <a className="retk-button" href={page} target="_blank" rel="noopener">
            {t(copy.detailed, locale)}
            <ExternalLink className="retk-icon" aria-hidden="true" />
          </a>
        </div>
      ) : null}
    </Sheet>
  );
}
