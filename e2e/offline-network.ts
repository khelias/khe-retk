/** What the e2e server answers, set by a spec through POST /__e2e. */
export interface NetworkState {
  /** `open` serves the site, `redirect` and `block` are Access, `down` drops the connection. */
  access: 'open' | 'redirect' | 'block' | 'down';
  /** Served as `/sw.js` in place of the built worker. */
  worker: string | null;
  /** `/api/`: `none` is the site without a reader, which answers it with the page; `on`
   *  is the reader; `down` is the proxy with no reader behind it; `redirect` is Access
   *  turning the call alone away. */
  reader: 'none' | 'on' | 'down' | 'redirect';
}

export const OPEN_NETWORK: NetworkState = { access: 'open', worker: null, reader: 'none' };

/** The reader's one trip here, under a name the bundled trips do not have, and its read. */
export const TREK_TITLE = 'TREKist';
export const TREK_READ_AT = '2026-12-16T12:00:00.000Z';

export const LOGIN_TEXT = 'Access login page';
