/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `'1'` in a share build: one trip on its own slug, so the atlas and the links
   *  to other trips are gone. Vite folds it to a literal where it is read
   *  (`build-mode.ts`, `trips.ts`), and the dead branches drop out of the bundle. */
  readonly VITE_SHARE_BUILD?: string;
  /** `'1'`, beside `VITE_SHARE_BUILD`, when the shared trip is its whole plan:
   *  the trip page in place of the look-back (ADR-017). */
  readonly VITE_SHARE_PLAN?: string;
  /** `'1'` in the public demo at khe.ee/trips/: invented trips with every
   *  view of the atlas and a frozen clock (ADR-018). */
  readonly VITE_DEMO_BUILD?: string;
}

/** When the trips in the bundle were last changed, as an ISO moment; the offline line says which copy of the trips this is. */
declare const __SAVED_AT__: string;
