/**
 * Which app this bundle is. `atlas` is the private atlas. A `share` build is
 * one trip on its own unguessable slug: no atlas to browse back to, no
 * links to the rest of the family's travel. (`App.tsx` alone reads
 * whether it is the look-back or the whole plan, ADR-017.) The `demo` build is
 * the public khe.ee/trips/: invented trips with every view of the atlas and a
 * frozen clock (ADR-018). The flags are folded to literals at build time, so
 * the branches they guard are dead code elsewhere.
 */
export type BuildMode = 'atlas' | 'share' | 'demo';

export const buildMode: BuildMode =
  import.meta.env.VITE_SHARE_BUILD === '1' ? 'share' : import.meta.env.VITE_DEMO_BUILD === '1' ? 'demo' : 'atlas';
