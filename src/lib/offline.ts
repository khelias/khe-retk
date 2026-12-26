// Names the page and the service worker share. Nothing here may touch the DOM: the worker
// imports this file too.

/** Every cache of the installed app starts with this, so the kill-switch finds them all. */
export const CACHE_PREFIX = 'trips-';

/** The map host, whose style, fonts and tiles the worker keeps. */
export const TILE_ORIGIN = 'https://tiles.openfreemap.org';

/** On a navigation, asks the worker to let Access's redirect through, so it can ask for a sign-in. */
export const SIGN_IN_PARAM = 'signin';

/** Set on `<html>` by the worker when it answers a navigation from the saved copy because the network gave
 *  none (no road, too slow, or an error): the page then says it is the copy. */
export const SAVED_ATTRIBUTE = 'data-trips-saved';

/** Set on `<html>` by the worker when it answers an Access redirect or block with the saved shell. */
export const SIGN_IN_ATTRIBUTE = 'data-trips-signin';
