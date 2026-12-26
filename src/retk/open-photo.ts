import { createContext } from 'react';

/** Opens a photo over the whole screen, with the rest of its day's; absent
 *  where nothing can open it, and there a photo is only a picture. */
export const OpenPhoto = createContext<((src: string) => void) | undefined>(undefined);
