// The rules of the picked photos' cache, apart from the worker so they can be tested alone.
import { PHOTO_ID } from '../src/data/photo-id.ts';

/** What the photos viewed may take on a device, TREK's pictures among them: about 280 previews at the measured 470 KB, enough
 *  for the five trips that have picks, not every future one. WebKit's origin quota is far above
 *  this, but it evicts a whole origin, saved trips too, when the phone runs short of space. */
export const PHOTO_CAP_BYTES = 128 * 1024 * 1024;

const PHOTO_PATH = /^\/photos\/([^/]+)\.jpg$/;

/** Whether a same-origin path is a picked photo, which the deploy writes under `/photos/`. */
export function isPhotoPath(pathname: string): boolean {
  const id = PHOTO_PATH.exec(pathname)?.[1];
  return id !== undefined && PHOTO_ID.test(id);
}

/** The server's own answer, not a sign-in page or a redirect to one. */
export const keepable = (response: Response): boolean => response.ok && response.type === 'basic' && !response.redirected;

const ofType = (response: Response, type: string): boolean =>
  keepable(response) && (response.headers.get('content-type') ?? '').startsWith(type);

export const keepablePhoto = (response: Response): boolean => ofType(response, 'image/');

/** The reader's own trips document: not the page itself where there is no reader, not an
 *  error. */
export const keepableTrips = (response: Response): boolean => ofType(response, 'application/json');
