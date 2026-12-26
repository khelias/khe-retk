/**
 * A TREK trip's Collab notes and links become ordinary `notes` and `resources` of the stored
 * trip (ADR-019), told apart by their ids alone. The one filter both share paths go through
 * (`toPlanTrip`) drops them unless `share.collab` says the link carries them.
 */
export const COLLAB_NOTE_PREFIX = 'collab-note-';
export const COLLAB_LINK_PREFIX = 'collab-link-';

export const isCollabId = (id: string): boolean => id.startsWith(COLLAB_NOTE_PREFIX) || id.startsWith(COLLAB_LINK_PREFIX);
