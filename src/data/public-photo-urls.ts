import type { TripPhotos } from './photos';

/**
 * A public build's photos by trip id, resolved to the files Vite emits. Empty
 * here; `vite.config.ts` swaps in a generated module for the demo and for a plan
 * share with photos.
 */
export const publicPhotos: Readonly<Record<string, TripPhotos>> = {};
