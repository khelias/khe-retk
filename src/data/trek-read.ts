/** TREK's read behind the trips on screen (ADR-019): when, and whether the answer was the
 *  device's saved copy. Apart from `trips.ts`, so the offline line does not load the trips. */
export interface TrekRead {
  at: string;
  saved: boolean;
}

let read: TrekRead | undefined;

/** `undefined` while the trips on screen are all bundled. */
export const trekRead = (): TrekRead | undefined => read;

/** Set once, as the trips load and before anything draws them. */
export const noteTrekRead = (value: TrekRead | undefined): void => { read = value; };
