import { createContext } from 'react';
import type { StayCard } from '@/data/types';

/** Opens a stay's sheet, from its row in Info, its photo or a day's night
 *  line; absent where no sheet can open, and there the stay's own page opens. */
export const OpenStay = createContext<((stay: StayCard) => void) | undefined>(undefined);
