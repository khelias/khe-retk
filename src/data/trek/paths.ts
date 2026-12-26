/*
 * The reader's addresses (ADR-019), one home for the reader, the mapper, the page and the
 * service worker. Nothing here may touch the DOM, and the worker bundles it without zod.
 */
import { PHOTO_ID } from '../photo-id.ts';

/** Set by the worker on an answer it gives from its saved copy. */
export const SAVED_HEADER = 'x-trips-saved';
/** Where the reader answers with TREK's trips. */
export const TRIPS_PATH = '/api/trips';
/** What it serves pictures under, as keys of its trips document. */
export const TREK_KEY_PREFIX = '/api/trek';
/** An Immich-linked photo's key, before its asset id. */
export const IMMICH_PREFIX = `${TREK_KEY_PREFIX}/immich/`;
/** The only TREK files the reader serves. */
export const TREK_UPLOAD = /^\/uploads\/(places|covers)\/[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** A plan share's picture: `/r/<slug>/t/p-<file>` or `c-<file>` for a place's or a cover's
 *  upload, which the reader serves on the share's own address. */
const SHARE_PICTURE = /^\/r\/([a-z0-9]{16,64})\/t\/([pc])-([A-Za-z0-9][A-Za-z0-9._-]*)$/;
const UPLOAD_KIND = { p: 'places', c: 'covers' } as const;

/** The share picture's slug and the TREK upload path behind it, or `undefined`. */
export function sharePicture(path: string): { slug: string; upload: string } | undefined {
  const [, slug, kind, file] = SHARE_PICTURE.exec(path) ?? [];
  return slug && kind && file ? { slug, upload: `/uploads/${UPLOAD_KIND[kind as 'p' | 'c']}/${file}` } : undefined;
}

/** The address a TREK upload has on a share, or `undefined` when it is no upload. */
export function shareAddress(slug: string, key: string): string | undefined {
  const match = /^\/uploads\/(places|covers)\/(.+)$/.exec(key.startsWith(TREK_KEY_PREFIX) ? key.slice(TREK_KEY_PREFIX.length) : '');
  return match && TREK_UPLOAD.test(`/uploads/${match[1] ?? ''}/${match[2] ?? ''}`)
    ? `/r/${slug}/t/${match[1] === 'places' ? 'p' : 'c'}-${match[2] ?? ''}`
    : undefined;
}

/** Whether a key or path is a picture the reader serves. */
export function isTrekPicture(path: string): boolean {
  if (!path.startsWith(`${TREK_KEY_PREFIX}/`)) return false;
  return path.startsWith(IMMICH_PREFIX)
    ? PHOTO_ID.test(path.slice(IMMICH_PREFIX.length))
    : TREK_UPLOAD.test(path.slice(TREK_KEY_PREFIX.length));
}
