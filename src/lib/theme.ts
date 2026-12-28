/** Where the visitor's light or dark choice is stored (estate ADR-014 point 6); the rules are `@khelias/ui/theme`'s.
 *  The demo is a room of khe.ee, so it reads and stores the choice made on any of its pages. */
export const themeStorageKey = (demo: boolean): string => (demo ? 'khe-theme' : 'khe-trips-theme');
