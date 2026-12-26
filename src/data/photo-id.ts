/** An Immich asset id: the only thing a pick holds, and the photo's file name. Kept apart
 *  from the picks' schema so the service worker reads it without bundling zod. */
export const PHOTO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
