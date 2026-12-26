import { createContext } from 'react';
import type { DayCard } from '@/data/types';

/** Opens the sheet of a day's weather, from its row on a day or on Täna. */
export const OpenWeather = createContext<((day: DayCard) => void) | undefined>(undefined);
