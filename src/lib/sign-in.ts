import { SIGN_IN_ATTRIBUTE, SIGN_IN_PARAM } from './offline';

/** Whether Access turned this page load away and the worker opened the saved trips instead. */
export function signInOffered(): boolean {
  return document.documentElement.hasAttribute(SIGN_IN_ATTRIBUTE);
}

/**
 * This page's address with the parameter that has the worker let Access's login through. The full
 * address, because a path of `//host/` on its own would lead to another site.
 */
export function signInHref(): string {
  const url = new URL(window.location.href);
  url.searchParams.set(SIGN_IN_PARAM, '1');
  url.hash = '';
  return url.href;
}

/** Access returns to the address it was given; the parameter has done its work by then. */
export function clearSignInParam(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(SIGN_IN_PARAM)) return;
  url.searchParams.delete(SIGN_IN_PARAM);
  window.history.replaceState({}, '', url.href);
}
